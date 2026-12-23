// A paid report that cannot be delivered is refunded once, in full, without
// anyone having to notice.
const os = require('os');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dpro-refunds-'));
process.env.DB_PATH = path.join(tmpRoot, 'test.db');
process.env.REPORTS_DIR = path.join(tmpRoot, 'reports');
delete process.env.STRIPE_WEBHOOK_SECRET;

const request = require('supertest');
const { getDb, closeDb } = require('../db');
const app = require('../index.js');
const { oweRefund, createRefunder } = require('../refunds.js');
const { reportKey } = require('../reportLinks.js');

const db = getDb();
let n = 0;
function addOrder({ status = 'refunding', session = `cs_test_${n + 1}`, amount = 499 } = {}) {
  n += 1;
  const id = `diag_17304230000${String(n).padStart(2, '0')}_abcdef02`;
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO diagnostic_submissions (id, status, payload, stripe_session_id, amount_paid_cents, created_at, updated_at)
    VALUES (?, ?, '{}', ?, ?, ?, ?)`).run(id, status, session, amount, now, now);
  return id;
}
const statusOf = (id) => db.prepare('SELECT status FROM diagnostic_submissions WHERE id = ?').get(id).status;
const refundOf = (id) => db.prepare('SELECT * FROM refunds WHERE submission_id = ?').get(id);

function fakeStripe(create = async () => ({ id: 're_1', status: 'succeeded' })) {
  return {
    checkout: { sessions: { retrieve: jest.fn(async (id) => ({ id, payment_intent: `pi_${id}` })) } },
    refunds: { create: jest.fn(create) },
  };
}
const refunderFor = (stripe) => createRefunder({ db, getStripe: () => stripe });

beforeEach(() => db.prepare('DELETE FROM refunds').run());
afterAll(() => {
  closeDb();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test('a failed order is refunded in full, once', async () => {
  const id = addOrder();
  expect(oweRefund(db, id)).toBe(true);
  expect(oweRefund(db, id)).toBe(true);
  const stripe = fakeStripe();
  const refunder = refunderFor(stripe);
  await Promise.all([refunder.run(), refunder.run()]);
  await refunder.run();
  expect(stripe.refunds.create).toHaveBeenCalledTimes(1);
  const [params, options] = stripe.refunds.create.mock.calls[0];
  expect(params).toMatchObject({ payment_intent: `pi_cs_test_${n}`, metadata: { submissionId: id } });
  expect(params).not.toHaveProperty('amount');
  expect(options.idempotencyKey).toContain(`cs_test_${n}`);
  expect(statusOf(id)).toBe('refunded');
  expect(refundOf(id)).toMatchObject({ state: 'done', refund_id: 're_1', amount_cents: 499 });
});

test('nothing is owed when nothing was charged through Stripe', () => {
  expect(oweRefund(db, addOrder({ amount: 0 }))).toBe(false);
  expect(oweRefund(db, addOrder({ session: null }))).toBe(false);
  expect(oweRefund(db, 'diag_missing')).toBe(false);
  expect(db.prepare('SELECT count(*) n FROM refunds').get().n).toBe(0);
});

test.each([
  ['Stripe is unreachable', async () => { throw new Error('ECONNRESET'); }],
  ['Stripe reports the refund as failed', async () => ({ id: 're_x', status: 'failed' })],
])('when %s it stays owed, waits, then tries again with a new key', async (_name, broken) => {
  const id = addOrder();
  oweRefund(db, id);
  const stripe = fakeStripe();
  stripe.refunds.create.mockImplementationOnce(broken);
  const refunder = refunderFor(stripe);
  const t = Date.now();
  await refunder.run(t);
  expect(statusOf(id)).toBe('refunding');
  expect(refundOf(id)).toMatchObject({ state: 'due', attempts: 1 });
  await refunder.run(t + 1000);
  expect(stripe.refunds.create).toHaveBeenCalledTimes(1);
  await refunder.run(t + 60_000);
  expect(statusOf(id)).toBe('refunded');
  const keys = stripe.refunds.create.mock.calls.map(([, o]) => o.idempotencyKey);
  expect(new Set(keys).size).toBe(2);
});

test('an attempt cut short by a crash is repeated with the same key', async () => {
  const id = addOrder();
  oweRefund(db, id);
  const lost = fakeStripe(() => new Promise(() => {}));
  refunderFor(lost).run();
  await new Promise((r) => setTimeout(r, 20));
  const next = fakeStripe();
  await refunderFor(next).run();
  expect(next.refunds.create.mock.calls[0][1]).toEqual(lost.refunds.create.mock.calls[0][1]);
});

test('a payment already refunded by hand counts as done', async () => {
  const id = addOrder();
  oweRefund(db, id);
  await refunderFor(fakeStripe(async () => { throw Object.assign(new Error('x'), { code: 'charge_already_refunded' }); })).run();
  expect(statusOf(id)).toBe('refunded');
});

test('one refund that cannot be sent does not hold up the next', async () => {
  const [bad, good] = [addOrder(), addOrder()];
  oweRefund(db, bad, 1000);
  oweRefund(db, good, 2000);
  const stripe = fakeStripe();
  stripe.checkout.sessions.retrieve.mockRejectedValueOnce(new Error('no such session'));
  await refunderFor(stripe).run();
  expect([statusOf(bad), statusOf(good)]).toEqual(['refunding', 'refunded']);
});

describe.each(['refunding', 'refunded'])('an order that is %s stays closed', (status) => {
  let id;
  beforeAll(() => { id = addOrder({ status }); });
  afterEach(() => {
    expect(statusOf(id)).toBe(status);
    expect(db.prepare('SELECT 1 FROM report_jobs WHERE submission_id = ?').get(id)).toBeUndefined();
  });

  test('to a manual re-run', () => request(app).post('/analyzeDiagnostic').send({ submissionId: id }).expect(402));
  test('to the ensure route', () => request(app).post('/reports/ensure').send({ submissionId: id }).expect(409));
  test('to a replayed payment event', async () => {
    db.prepare("INSERT INTO analyses (id, submission_id, status) VALUES (?, ?, 'failed')").run(id, id);
    const event = { id: 'evt_r', type: 'checkout.session.completed', data: { object: { id: 'cs_r', metadata: { submissionId: id }, amount_total: 499 } } };
    const res = await request(app).post('/stripeWebhookForward').set('Content-Type', 'application/json').send(JSON.stringify(event));
    expect(res.body).toEqual({ received: true, duplicate: true });
  });
  test('and the waiting page is told', async () => {
    const res = await request(app).get('/reports/signed-url').query({ submissionId: id }).set('x-report-key', reportKey(db, id)).expect(400);
    expect(res.body.status).toBe(status);
  });
});

test('checkout to failure to refund works end to end and survives a restart', async () => {
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'e2e-'));
  const [llm, refunds] = ['llm.log', 'refunds.log'].map((f) => path.join(dir, f));
  fs.writeFileSync(refunds, '');
  const port = await new Promise((resolve) => {
    const probe = net.createServer().listen(0, () => {
      const { port: free } = probe.address();
      probe.close(() => resolve(free));
    });
  });
  const env = {
    ...process.env, NODE_ENV: 'test', PORT: String(port), DB_PATH: path.join(dir, 'r.db'), REPORTS_DIR: path.join(dir, 'reports'),
    REPORT_RETRY_MS: '1', LLM_API_KEY: 'sk-unit-test-fake-key-not-real', STRIPE_SECRET_KEY: 'sk_test_unit',
    FAKE_LLM_LOG: llm, FAKE_LLM_HOLD: path.join(dir, 'none'), FAKE_LLM_EMPTY: '1', FAKE_REFUND_LOG: refunds,
  };
  const helper = (f) => ['--require', path.join(__dirname, 'helpers', f)];
  const boot = () => spawn('node', [...helper('stripe-preload.js'), ...helper('openai-preload.js'), 'index.js'],
    { cwd: path.join(__dirname, '..'), env, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}`;
  const post = async (route, body) => (await fetch(url + route, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })).json();
  const until = async (check) => {
    for (const end = Date.now() + 20_000; Date.now() < end;) {
      if (await check()) return;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error('timed out');
  };
  const healthy = () => fetch(`${url}/healthz`).then((r) => r.ok, () => false);
  const sent = () => fs.readFileSync(refunds, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));

  let server = boot();
  try {
    await until(healthy);
    const { submissionId } = await post('/saveSubmission', { payload: { equipmentType: 'automotive', make: 'Ford', model: 'F-150', symptoms: 'Rough idle' } });
    const { sessionId } = await post('/createCheckoutSession', { submissionId });
    await post('/stripeWebhookForward', {
      id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: sessionId, metadata: { submissionId }, amount_total: 499 } },
    });
    const refunded = async () => (await post('/analysisStatus', { submissionId })).status === 'refunded';
    await until(refunded);
    expect(sent()).toEqual([expect.objectContaining({ payment_intent: `pi_${sessionId}` })]);

    const gone = new Promise((resolve) => { server.once('exit', resolve); });
    server.kill('SIGKILL');
    await gone;
    server = boot();
    await until(healthy);
    await new Promise((r) => setTimeout(r, 500));
    expect(await refunded()).toBe(true);
    expect(sent()).toHaveLength(1);
  } finally {
    server.kill('SIGKILL');
  }
}, 60_000);
