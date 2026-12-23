// The owner hears about every order that went wrong, and about nothing else.
const os = require('os');
const fs = require('fs');
const path = require('path');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dpro-alerts-'));
process.env.DB_PATH = path.join(tmpRoot, 'test.db');
delete process.env.STRIPE_WEBHOOK_SECRET;

const request = require('supertest');
const { getDb, closeDb } = require('../db');
const app = require('../index.js');
const { problems } = require('../scripts/order-alerts.js');

const db = getDb();
const NOW = Date.parse('2026-12-23T12:00:00Z');
const ago = (minutes) => new Date(NOW - minutes * 60_000).toISOString();
const found = () => problems(db, NOW);

function addOrder(id, status, { paidAt = ago(1), session = `cs_${id}` } = {}) {
  db.prepare(`INSERT INTO diagnostic_submissions (id, status, payload, stripe_session_id, paid_at, created_at, updated_at)
    VALUES (?, ?, '{"email":"someone@example.com"}', ?, ?, ?, ?)`).run(id, status, session, paidAt, ago(60), ago(1));
}
const addJob = (id, state) => db.prepare(`INSERT INTO report_jobs (submission_id, state, run_after, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?)`).run(id, state, ago(5), ago(5), ago(5));
const addRefund = (id, state, attempts) => db.prepare(`INSERT INTO refunds
  (stripe_session_id, submission_id, amount_cents, state, attempts, run_after, created_at, updated_at)
  VALUES (?, ?, 499, ?, ?, ?, ?, ?)`).run(`cs_${id}`, id, state, attempts, ago(5), ago(5), ago(5));
const pay = (object) => request(app).post('/stripeWebhookForward').set('Content-Type', 'application/json')
  .send(JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { amount_total: 499, ...object } } }));

beforeEach(() => {
  for (const table of ['emails', 'report_jobs', 'refunds', 'payment_problems', 'analyses', 'diagnostic_submissions']) db.prepare(`DELETE FROM ${table}`).run();
});
afterAll(() => {
  closeDb();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test('healthy orders raise nothing', () => {
  addOrder('unpaid', 'pending', { paidAt: null, session: null });
  addOrder('fresh', 'processing', { paidAt: ago(14) });
  addJob('fresh', 'running');
  addOrder('ready', 'ready', { paidAt: ago(500) });
  addJob('ready', 'done');
  expect(found()).toEqual([]);
});

test.each([['refunding', 'on its way'], ['refunded', 'Refunded.'], ['failed', 'Nothing was charged']])('a failed report that is %s says what happened to the money', (status, text) => {
  addOrder('a', status);
  addJob('a', 'failed');
  expect(found()).toHaveLength(1);
  expect(found()[0].text).toContain(text);
});

test('a refund is raised once Stripe has refused it three times', () => {
  addOrder('a', 'refunding');
  addRefund('a', 'due', 2);
  expect(found()).toEqual([]);
  db.prepare('UPDATE refunds SET attempts = 3').run();
  expect(found()[0].key).toBe('refund_stuck:cs_a');
  db.prepare("UPDATE refunds SET state = 'done'").run();
  expect(found()).toEqual([]);
});

test('an order email is raised once it has failed three times', () => {
  addOrder('a', 'ready');
  db.prepare(`INSERT INTO emails (submission_id, kind, state, attempts, run_after, created_at, updated_at)
    VALUES ('a', 'ready', 'due', 2, ?, ?, ?)`).run(ago(5), ago(5), ago(5));
  expect(found()).toEqual([]);
  db.prepare('UPDATE emails SET attempts = 3').run();
  expect(found()).toHaveLength(1);
});

test('a report not finished 15 minutes after payment is raised', () => {
  addOrder('a', 'processing', { paidAt: ago(16) });
  expect(found()[0].key).toMatch(/^report_stalled:a:/);
});

test('a payment with no order ID, or for an unknown order, is raised once', async () => {
  await pay({ id: 'cs_1' }).expect(400);
  await pay({ id: 'cs_1' }).expect(400);
  await pay({ id: 'cs_2', metadata: { submissionId: 'diag_gone' } }).expect(200);
  expect(found().map((p) => p.key).sort()).toEqual(['payment_problem:cs_1', 'payment_problem:cs_2']);
});

test('a second payment for one order is raised, a replay or a free one is not', async () => {
  addOrder('a', 'ready', { session: 'cs_first' });
  db.prepare("INSERT INTO analyses (id, submission_id, status) VALUES ('a', 'a', 'ready')").run();
  await pay({ id: 'cs_first', metadata: { submissionId: 'a' } }).expect(200);
  await pay({ id: 'cs_free', metadata: { submissionId: 'a' }, amount_total: 0 }).expect(200);
  expect(found()).toEqual([]);
  await pay({ id: 'cs_second', metadata: { submissionId: 'a' } }).expect(200);
  expect(found()[0].text).toContain('paid for twice');
});

test('an unmatched payment from before this table existed is still raised', () => {
  db.prepare("INSERT INTO analyses (id, submission_id, status) VALUES ('old', 'old', 'queued')").run();
  expect(found()[0].key).toBe('payment_problem:old');
});

test('alerts carry no customer details', () => {
  addOrder('a', 'failed', { paidAt: ago(16) });
  addJob('a', 'failed');
  expect(JSON.stringify(found())).not.toContain('example.com');
});
