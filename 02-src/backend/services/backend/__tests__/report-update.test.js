// A test result re-ranks the causes the report already named. Three per order,
// and only for whoever holds the private report key.
const os = require('os');
const fs = require('fs');
const path = require('path');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dpro-update-'));
process.env.DB_PATH = path.join(tmpRoot, 'test.db');
process.env.REPORTS_DIR = path.join(tmpRoot, 'reports');
process.env.EVIDENCE_UPLOADS_DIR = path.join(tmpRoot, 'uploads');
process.env.LLM_API_KEY = 'sk-unit-test-fake-key-not-real';

const mockUpdate = jest.fn();
const mockProbe = jest.fn();
jest.mock('openai', () => jest.fn().mockImplementation(() => ({
  chat: { completions: { create: (body) => (body.response_format ? mockUpdate(body) : mockProbe(body)) } },
})));

const request = require('supertest');
const { getDb, closeDb } = require('../db');
const app = require('../index.js');
const { reportKey } = require('../reportLinks.js');
const { checkUpdate, cleanResult, reserveUpdate, settleUpdate } = require('../reportUpdate.js');

const db = getDb();
const outcome = (label) => ({ label, means: `${label} matters.` });
const plan = {
  causes: [{ name: 'Worn plugs', confidence: 60, why: 'High miles.' }, { name: 'Failed coil', confidence: 40, why: 'One cylinder.' }],
  tests: [{ name: 'Swap the coil', why: '', how: 'Swap it.', pass: outcome('Stays'), fail: outcome('Moves') }, { name: 'Read the plugs', why: '', how: 'Look.', pass: outcome('Plugs OK'), fail: outcome('Plugs worn') }],
};
const moved = { test: 0, outcome: 'fail', reading: '' };
const raw = (over = {}) => ({
  effect: 'settled', changed: 'The misfire followed the coil, so the coil is the likely cause.', next_test: 2,
  causes: [{ cause: 1, confidence: 10, why: 'Worn plugs would not move with a coil.' }, { cause: 2, confidence: 92, why: 'The misfire followed it.' }], ...over,
});
const check = (over, { results = [moved], before = plan.causes, customer = '' } = {}) => checkUpdate(raw(over), { plan, before, results, customer });

describe('what counts as an answer', () => {
  test('a decisive result moves the right cause to the top and ends the testing', () => {
    expect(check()).toMatchObject({ effect: 'settled', next: null, causes: [{ name: 'Failed coil', confidence: 92 }, { name: 'Worn plugs', confidence: 10 }] });
  });

  test('a result that settles nothing leaves the ranking as it was, whatever the AI wrote', () => {
    const before = [{ name: 'Failed coil', confidence: 70, why: 'Earlier result.' }, { name: 'Worn plugs', confidence: 20, why: 'Less likely.' }];
    expect(check({ effect: 'no_change' }, { before })).toMatchObject({ effect: 'no_change', causes: before, next: 1 });
  });

  test('settled needs the numbers to agree', () => {
    const causes = (a, b) => ({ causes: [{ cause: 1, confidence: a, why: 'Why.' }, { cause: 2, confidence: b, why: 'Why.' }] });
    expect(check(causes(10, 79)).effect).toBe('narrowed');
    expect(check(causes(60, 85))).toMatchObject({ effect: 'narrowed', next: 1 });
    expect(check(causes(50, 85)).effect).toBe('settled');
  });

  test('a cause that was added, dropped, repeated or given a bad number is refused', () => {
    const [one, two] = raw().causes;
    for (const causes of [[one], [one, one], [one, two, { cause: 3, confidence: 5, why: 'New.' }], [one, { ...two, confidence: 140 }], [one, { ...two, confidence: 1.5 }], null]) {
      expect(check({ causes })).toBeNull();
    }
    expect(check({ effect: 'fixed' })).toBeNull();
    expect(check({ changed: '' })).toBeNull();
  });

  test('orders, made-up figures and links never reach the owner', () => {
    expect(check({ changed: 'The coil is bad. Replace the coil.' })).toBeNull();
    expect(check({ changed: 'The coil is likely. Moving to cylinder 3 fits it.' })).not.toBeNull();
    expect(check({ changed: 'The coil moved the misfire. See www.parts.example.com, torque 80 ft-lb.' }).changed).not.toMatch(/80|example/);
  });

  test('the owner’s own reading is kept, and a cause is never called by a number', () => {
    const changed = 'Cylinder 2 reads 40 psi against 175 psi, and 90 psi would be low.';
    expect(check({ changed }, { results: [{ ...moved, reading: 'cyl 2 is 40 psi, others 175' }] }).changed).toBe('Cylinder 2 reads 40 psi against 175 psi, and the service manual figure would be low.');
    expect(check({ changed: 'This points to cause 2.' })).toBeNull();
  });

  test('the next test is one without a result', () => {
    for (const next_test of [1, 9, null]) expect(check({ effect: 'narrowed', next_test }).next).toBe(1);
    expect(check({ effect: 'narrowed' }, { results: [{ ...moved, test: 1 }, moved] }).next).toBeNull();
  });

  test('something else needs words, and a reading has a limit', () => {
    expect(cleanResult({ test: 0, outcome: 'other', reading: '  ' }, plan)).toBeNull();
    expect(cleanResult({ test: 0, outcome: 'other', reading: ' odd\n noise ' }, plan)).toEqual({ test: 0, outcome: 'other', reading: 'odd noise' });
    for (const bad of [{ test: 2, outcome: 'pass' }, { test: '0', outcome: 'pass' }, { test: 0, outcome: 'constructor' }, { test: 0, outcome: 'pass', reading: 'x'.repeat(501) }, {}]) {
      expect(cleanResult(bad, plan)).toBeNull();
    }
  });
});

describe('POST /reports/update', () => {
  let n = 0;
  const order = (status = 'ready') => {
    const id = `diag_17304240000${String(n += 1).padStart(2, '0')}_abcdef01`;
    const now = new Date().toISOString();
    db.prepare('INSERT INTO diagnostic_submissions (id, status, payload, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, status, JSON.stringify({ equipmentType: 'automotive', make: 'Ford', model: 'F-150' }), now, now);
    db.prepare('INSERT INTO analyses (id, submission_id, full_analysis, sections, plan, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, id, 'The report.', '{}', JSON.stringify(plan), now);
    return id;
  };
  // A new address each time, so the rate limit does not count the suite as one caller.
  let caller = 0;
  const send = (id, body = moved, key = reportKey(db, id), from = `10.1.0.${caller += 1}`) => request(app).post('/reports/update')
    .set('X-Forwarded-For', from).set('x-report-key', key).send({ submissionId: id, ...body });
  const content = (id) => request(app).get('/reports/content').query({ submissionId: id }).set('x-report-key', reportKey(db, id)).expect(200);
  const answers = (over) => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(raw(over)) } }] });

  beforeEach(() => {
    mockUpdate.mockReset().mockResolvedValue(answers());
    mockProbe.mockReset().mockResolvedValue({ choices: [{ message: { content: 'ok' } }] });
  });
  afterAll(() => {
    closeDb();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  test('the answer is saved and shown with the report, which stays as it was', async () => {
    const id = order();
    expect((await content(id)).body.updates).toEqual({ left: 3, list: [] });
    const { body } = await send(id, { ...moved, reading: 'It moved to 3' }).expect(200);
    expect(body).toMatchObject({ left: 2, list: [{ test: 0, label: 'Moves', reading: 'It moved to 3', effect: 'settled', sameCause: false, causes: [{ name: 'Failed coil' }, {}] }] });
    const after = (await content(id)).body;
    expect(after.updates).toEqual(body);
    expect(after.plan).toEqual(plan);
  });

  test('later answers start from the ranking and results before them', async () => {
    const id = order();
    await send(id).expect(200);
    await send(id, { test: 1, outcome: 'pass' }).expect(200);
    mockUpdate.mockResolvedValueOnce(answers({ effect: 'narrowed', causes: [{ cause: 1, confidence: 70, why: 'Why.' }, { cause: 2, confidence: 20, why: 'Why.' }] }));
    expect((await send(id, { test: 1, outcome: 'fail' }).expect(200)).body.list.at(-1).sameCause).toBe(true);
    const asked = mockUpdate.mock.calls[1][0].messages[1].content;
    expect(asked).toContain('Failed coil (92% before this result)');
    expect(asked).toMatch(/Test 1, Swap the coil\. Result picked: Moves[^]*Test 2, Read the plugs\. Result picked: Plugs OK/);
  });

  test('a fourth update is refused without asking the AI', async () => {
    const id = order();
    for (let i = 0; i < 3; i += 1) await send(id).expect(200);
    expect((await send(id).expect(409)).body.code).toBe('UPDATES_USED');
    expect(mockUpdate).toHaveBeenCalledTimes(3);
    expect((await content(id)).body.updates.left).toBe(0);
  });

  test('two clicks at once use one update', async () => {
    const id = order();
    let release;
    mockUpdate.mockReturnValue(new Promise((resolve) => { release = () => resolve(answers()); }));
    const both = [send(id), send(id)].map((r) => r.then((res) => res));
    const refused = await Promise.race(both);
    expect(refused.body.code).toBe('UPDATE_RUNNING');
    release();
    expect((await Promise.all(both)).map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await content(id)).body.updates.left).toBe(2);
  });

  test('a failed answer is not counted', async () => {
    const id = order();
    mockUpdate.mockRejectedValueOnce(new Error('provider down'));
    expect((await send(id).expect(502)).body.code).toBe('UPDATE_FAILED');
    mockUpdate.mockResolvedValueOnce(answers({ causes: [] })).mockResolvedValueOnce(answers({ causes: [] }));
    await send(id).expect(502);
    expect((await content(id)).body.updates).toEqual({ left: 3, list: [] });
  });

  test('without the private key nothing happens', async () => {
    const id = order();
    for (const key of ['', 'wrong', reportKey(db, order())]) expect((await send(id, moved, key).expect(403)).body.code).toBe('REPORT_KEY_REQUIRED');
    await request(app).post('/reports/update').set('X-Forwarded-For', '10.2.0.1').send({}).expect(403);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test('an order that is not ready, or a bad result, is refused before it costs anything', async () => {
    for (const status of ['pending', 'paid', 'processing', 'refunded']) expect((await send(order(status)).expect(409)).body.code).toBe('NOT_UPDATABLE');
    const id = order();
    db.prepare('UPDATE analyses SET plan = NULL WHERE id = ?').run(id);
    await send(id).expect(409);
    expect((await content(id)).body.updates).toBeNull();
    await send(order(), { test: 7, outcome: 'pass' }).expect(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test('one visitor cannot keep trying', async () => {
    const id = order();
    const codes = [];
    for (let i = 0; i < 11; i += 1) codes.push((await send(id, moved, 'wrong', '10.3.0.1')).status);
    expect(codes).toEqual([...Array(10).fill(403), 429]);
  });
});

test('an update left running by a crash is given back, and its late answer is dropped', () => {
  const memory = require('better-sqlite3')(':memory:');
  memory.exec(fs.readFileSync(require.resolve('../db.js'), 'utf8').match(/CREATE TABLE IF NOT EXISTS report_updates[^;]+;/)[0]);
  const t = Date.now();
  const first = reserveUpdate(memory, 'a', moved, t);
  expect(reserveUpdate(memory, 'a', moved, t + 60_000)).toEqual({ refused: 'busy' });
  const second = reserveUpdate(memory, 'a', moved, t + 200_000);
  expect(second.n).toBe(1);
  expect(settleUpdate(memory, 'a', first, { late: true })).toBe(false);
  expect(settleUpdate(memory, 'a', second, { ok: true })).toBe(true);
  expect(reserveUpdate(memory, 'a', moved, t + 210_000).n).toBe(2);
});
