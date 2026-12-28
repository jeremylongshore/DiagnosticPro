const mockCreate = jest.fn();
jest.mock('openai', () => jest.fn().mockImplementation(() => ({ chat: { completions: { create: (...a) => mockCreate(...a) } } })));
const Database = require('better-sqlite3');
const { aiClient, costOf, aiCosts } = require('../aiUsage.js');

let db;
beforeEach(() => {
  db = new Database(':memory:');
  db.exec(`CREATE TABLE diagnostic_submissions (id TEXT, created_at TEXT);
    CREATE TABLE ai_usage (id INTEGER PRIMARY KEY, submission_id TEXT, step TEXT, model TEXT, usage TEXT, created_at TEXT)`);
});
afterEach(() => db.close());

const usage = { prompt_tokens: 10_000, completion_tokens: 3_000, prompt_tokens_details: { cached_tokens: 4_000, cache_write_tokens: 1_000 } };
const call = (body = { model: 'gpt-6.2-sol', messages: [{ content: 'private words' }] }, order = {}) =>
  aiClient({}, { db, submissionId: 'a', step: 'report', ...order }).chat.completions.create(body, { timeout: 5 });
const saved = () => db.prepare('SELECT * FROM ai_usage').all();

test('a call keeps its counts against the order, and none of its text', async () => {
  const reply = { choices: [{ message: { content: 'private answer' } }], usage };
  mockCreate.mockResolvedValue(reply);
  expect(await call()).toBe(reply);
  expect(mockCreate).toHaveBeenLastCalledWith(expect.objectContaining({ model: 'gpt-6.2-sol' }), { timeout: 5 });
  expect(saved()).toHaveLength(1);
  expect(saved()[0]).toMatchObject({ submission_id: 'a', step: 'report', model: 'gpt-6.2-sol', usage: JSON.stringify(usage) });
  expect(JSON.stringify(saved())).not.toContain('private');
});

test('a reply is still returned when its counts are missing or cannot be saved', async () => {
  mockCreate.mockResolvedValue({ choices: [] });
  await call();
  mockCreate.mockResolvedValue({ choices: [], usage });
  await call(undefined, { submissionId: undefined });
  expect(saved()).toHaveLength(0);
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  db.exec('DROP TABLE ai_usage');
  expect(await call()).toEqual({ choices: [], usage });
  expect(quiet).toHaveBeenCalledTimes(1);
  quiet.mockRestore();
});

test('a failed call still fails', async () => {
  mockCreate.mockRejectedValue(new Error('rate limit'));
  await expect(call()).rejects.toThrow('rate limit');
});

test('each kind of token is charged once, at its own rate', () => {
  // 5,000 plain at $2, 4,000 cached at $0.10, 1,000 written at $2.50, 3,000 out at $10
  expect(costOf('gpt-6.2-sol', usage)).toBeCloseTo(0.0429, 6);
  expect(costOf('gpt-6.2-sol', { prompt_tokens: 1000, completion_tokens: 100 })).toBeCloseTo(0.003, 6);
  expect(costOf('some-new-model', usage)).toBeNull();
  expect(costOf('gpt-6.2-sol', {})).toBeNull();
});

test('the summary averages whole reports and shows what it could not price', () => {
  const order = (id, age, calls) => {
    db.prepare("INSERT INTO diagnostic_submissions VALUES (?, datetime('now', ?))").run(id, age);
    for (const [step, output, model = 'gpt-6.2-sol'] of calls) {
      db.prepare('INSERT INTO ai_usage (submission_id, step, model, usage) VALUES (?, ?, ?, ?)').run(id, step, model, JSON.stringify({ prompt_tokens: 0, completion_tokens: output }));
    }
  };
  order('a', '-1 day', [['report', 10_000], ['plan', 5_000]]); // $0.15
  order('b', '-1 day', [['report', 5_000]]); // $0.05
  order('c', '-1 day', [['quoteRead', 1_000]]); // read, never paid: $0.01
  order('d', '-1 day', [['report', 90_000], ['plan', 1, 'some-new-model']]);
  order('old', '-60 days', [['report', 90_000]]);
  expect(aiCosts(db, 30)).toEqual({
    orders_with_a_report: 2, average_per_report_usd: 0.1, highest_report_usd: 0.15, spent_without_a_report_usd: 0.01,
    by_step_usd: { report: 1.05, plan: 0.05, quoteRead: 0.01 }, calls_without_a_price: 1
  });
  expect(aiCosts(db, 1000).orders_with_a_report).toBe(3);
});
