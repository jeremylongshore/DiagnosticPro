process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.LLM_API_KEY = 'sk-unit-test-fake-key-not-real';

const mockCreate = jest.fn();
jest.mock('openai', () => jest.fn().mockImplementation(() => ({ chat: { completions: { create: (...args) => mockCreate(...args) } } })));

const request = require('supertest');
const app = require('../index.js');
const { createAiCheck } = require('../aiCheck.js');
const { getDb } = require('../db');

const noCredit = Object.assign(new Error('You have no credits remaining.'), { status: 429, code: 'credit_balance_exhausted', type: 'insufficient_quota' });
const fail = (error) => async () => { throw error; };

test.each([
  [noCredit, 'credit_balance_exhausted'],
  [Object.assign(new Error('bad key'), { status: 401 }), '401'],
  [Object.assign(new Error('slow down'), { status: 429, code: 'rate_limit_exceeded' }), null],
  [Object.assign(new Error('server error'), { status: 500 }), null],
  [new Error('timed out'), null],
])('only an account problem stops orders: %s', async (error, reason) => {
  expect(await createAiCheck({ probe: fail(error) })()).toBe(reason);
});

test('it asks once for many orders, asks sooner after a problem, and reports each change once', async () => {
  let time = 0;
  let error = noCredit;
  const probe = jest.fn(async () => { if (error) throw error; });
  const onChange = jest.fn();
  const check = createAiCheck({ probe, onChange, now: () => time });
  await Promise.all([check(), check()]);
  time = 59_000; await check();
  expect(probe).toHaveBeenCalledTimes(1);
  error = null; time = 61_000;
  expect(await check()).toBeNull();
  time += 299_000; await check();
  expect(probe).toHaveBeenCalledTimes(2);
  expect(onChange.mock.calls).toEqual([['credit_balance_exhausted'], [null]]);
});

test('a timeout neither clears a known problem nor counts as an all-clear', async () => {
  let error = new Error('timed out');
  const probe = jest.fn(async () => { throw error; });
  let time = 0;
  const check = createAiCheck({ probe, now: () => time });
  expect(await check()).toBeNull();
  time += 1; error = noCredit;
  expect(await check()).toBe('credit_balance_exhausted');
  time += 61_000; error = new Error('timed out');
  expect(await check()).toBe('credit_balance_exhausted');
});

test('an order is refused before payment, and nothing is stored', async () => {
  mockCreate.mockRejectedValue(noCredit);
  const res = await request(app).post('/saveSubmission')
    .send({ payload: { equipmentType: 'automotive', model: 'Camry', problemDescription: 'Grinds when starting', email: 'test@example.com' } });
  expect(res.status).toBe(503);
  expect(res.body.code).toBe('REPORTS_PAUSED');
  expect(JSON.stringify(res.body)).not.toMatch(/credit|OpenAI/i);
  expect(getDb().prepare('SELECT count(*) n FROM diagnostic_submissions').get().n).toBe(0);
});

test('the owner is told once a day while the account is blocked, and not otherwise', async () => {
  const { aiAccountProblem } = require('../scripts/order-alerts.js');
  const now = new Date('2026-12-25T12:00:00Z');
  expect(await aiAccountProblem(async () => 'credit_balance_exhausted', now))
    .toEqual([{ key: 'ai_account:2026-12-25', text: expect.stringContaining('payment is paused') }]);
  expect(await aiAccountProblem(async () => null, now)).toEqual([]);
});
