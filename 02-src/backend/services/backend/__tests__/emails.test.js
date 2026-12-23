// Customers get their report link by email: once per event, to one address, and
// despite restarts and mail outages.
const os = require('os');
const fs = require('fs');
const path = require('path');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dpro-emails-'));
process.env.DB_PATH = path.join(tmpRoot, 'test.db');
delete process.env.STRIPE_WEBHOOK_SECRET;

const nodemailer = require('nodemailer');
const request = require('supertest');
const { getDb, closeDb } = require('../db');
const app = require('../index.js');
const { queueEmail, createMailer, mailTransport } = require('../emails.js');
const { oweRefund, createRefunder } = require('../refunds.js');
const { holdsKey } = require('../reportLinks.js');

const db = getDb();
let n = 0;
function addOrder(status, payload = {}) {
  n += 1;
  const id = `diag_17304240000${String(n).padStart(2, '0')}_abcdef03`;
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO diagnostic_submissions (id, status, payload, stripe_session_id, amount_paid_cents, created_at, updated_at)
    VALUES (?, ?, ?, ?, 499, ?, ?)`).run(id, status, JSON.stringify({ make: 'Trane', model: 'XR16', year: '2015', email: 'pat@example.com', ...payload }), `cs_${n}`, now, now);
  return id;
}
const emailsOf = (id) => db.prepare('SELECT kind, state, attempts, last_error FROM emails WHERE submission_id = ? ORDER BY kind').all(id);

// Builds the real message without sending it.
function mailbox(before = async () => {}) {
  const builder = nodemailer.createTransport({ streamTransport: true, buffer: true });
  const got = [];
  return {
    got,
    sendMail: async (options) => {
      await before(options);
      const { envelope, message } = await builder.sendMail(options);
      got.push({ ...options, to: envelope.to, raw: message.toString() });
    },
  };
}
const mailerFor = (transport) => createMailer({
  db, transport, from: 'noreply@example.org', replyTo: 'help@example.org', siteUrl: 'https://site.test/',
});

beforeEach(() => db.prepare('DELETE FROM emails').run());
afterAll(() => {
  closeDb();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test('the ready email goes once, to the customer, with a link that opens the report', async () => {
  const id = addOrder('ready');
  queueEmail(db, id, 'ready');
  queueEmail(db, id, 'ready');
  const box = mailbox();
  const mailer = mailerFor(box);
  await Promise.all([mailer.run(), mailer.run()]);
  await mailerFor(box).run();
  expect(box.got).toHaveLength(1);
  const [mail] = box.got;
  expect(mail.to).toEqual(['pat@example.com']);
  expect(mail.subject).toBe('Your diagnostic report is ready: 2015 Trane XR16');
  expect(mail.raw).toMatch(/Reply-To: help@example\.org/);
  const key = mail.text.match(new RegExp(`https://site\\.test/report/${id}#(\\S+)`))[1];
  expect(holdsKey(db, id, key)).toBe(true);
  expect(mail.html).toContain(`href="https://site.test/report/${id}#${key}"`);
});

test('a payment queues the order email with it, and a replay does not repeat it', async () => {
  const id = addOrder('pending');
  const pay = () => request(app).post('/stripeWebhookForward').set('Content-Type', 'application/json').send(JSON.stringify({
    id: 'evt_1', type: 'checkout.session.completed',
    data: { object: { id: 'cs_paid', amount_total: 499, metadata: { submissionId: id } } },
  })).expect(200);
  await pay();
  await pay();
  expect(emailsOf(id)).toMatchObject([{ kind: 'paid', state: 'due' }]);
});

test('a refund queues an email that states the amount and has no report link', async () => {
  const id = addOrder('refunding');
  oweRefund(db, id);
  const onRefunded = jest.fn();
  await createRefunder({ db, onRefunded, getStripe: () => ({
    checkout: { sessions: { retrieve: async () => ({ payment_intent: 'pi_1' }) } },
    refunds: { create: async () => ({ id: 're_1', status: 'succeeded' }) },
  }) }).run();
  expect(onRefunded).toHaveBeenCalledTimes(1);
  const box = mailbox();
  await mailerFor(box).run();
  expect(box.got[0].text).toContain('refunded your $4.99 in full');
  expect(box.got[0].text + box.got[0].html).not.toContain('/report/');
});

test('an email the order has moved past is dropped', async () => {
  const id = addOrder('ready');
  queueEmail(db, id, 'paid');
  const box = mailbox();
  await mailerFor(box).run();
  expect(box.got).toEqual([]);
  expect(emailsOf(id)[0].state).toBe('dropped');
});

test.each(['', 'nobody', 'a@example.com, b@example.com', 'A <a@example.com>', 'a@example.com\nBcc: b@example.com'])(
  'the address %j gets nothing', async (email) => {
    const id = addOrder('ready', { email });
    queueEmail(db, id, 'ready');
    const box = mailbox();
    await mailerFor(box).run();
    expect(box.got).toEqual([]);
  });

test('what the customer typed cannot add headers or markup', async () => {
  const id = addOrder('ready', { make: '<b>Trane</b>\r\nBcc: other@example.com', model: '"><script>' });
  queueEmail(db, id, 'ready');
  const box = mailbox();
  await mailerFor(box).run();
  expect(box.got[0].to).toEqual(['pat@example.com']);
  expect(box.got[0].raw).not.toMatch(/^Bcc:/im);
  expect(box.got[0].html).not.toMatch(/<b>|<script>/);
});

test('a mail outage delays an email, never holds up the next, and never records the address', async () => {
  const [first, second] = [addOrder('ready', { email: 'down@example.com' }), addOrder('ready')];
  for (const id of [first, second]) queueEmail(db, id, 'ready');
  let down = true;
  const box = mailbox(async ({ to }) => {
    if (down && to.address.startsWith('down')) throw Object.assign(new Error('451 down@example.com try later'), { code: 'EENVELOPE', responseCode: 451 });
  });
  const mailer = mailerFor(box);
  const t = Date.now();
  await mailer.run(t);
  expect(emailsOf(first)).toEqual([{ kind: 'ready', state: 'due', attempts: 1, last_error: 'EENVELOPE 451' }]);
  expect(emailsOf(second)[0].state).toBe('sent');
  down = false;
  await mailer.run(t + 1000);
  expect(box.got).toHaveLength(1);
  await mailer.run(t + 60_000);
  expect(emailsOf(first)[0].state).toBe('sent');
});

test('a refused address and a day-old email are given up on, a refused login is not', async () => {
  const id = addOrder('ready');
  const attempt = async (error, now) => {
    db.prepare('DELETE FROM emails').run();
    queueEmail(db, id, 'ready');
    await mailerFor(mailbox(async () => { throw Object.assign(new Error('x'), error); })).run(now);
    return emailsOf(id)[0].state;
  };
  expect(await attempt({ code: 'EENVELOPE', responseCode: 550 })).toBe('failed');
  expect(await attempt({ code: 'EAUTH', responseCode: 535 })).toBe('due');
  expect(await attempt({}, Date.now() + 25 * 3600_000)).toBe('failed');
});

test('without complete mail settings nothing starts', () => {
  expect(mailTransport({ SMTP_HOST: 'mail.test', SMTP_USER: 'u' })).toBeNull();
  const log = jest.fn();
  createMailer({ db, transport: null, log }).start();
  expect(log.mock.calls[0][0].error.code).toBe('MAIL_NOT_SET_UP');
});
