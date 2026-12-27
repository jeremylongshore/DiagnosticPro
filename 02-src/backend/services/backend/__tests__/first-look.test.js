process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';

const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'first-look-'));
process.env.RECALLS_DB_PATH = path.join(dir, 'missing.db');
const app = require('../index.js');
const { codeMeanings } = require('../firstLook.js');
const TITLES = require('../codeTitles.json');

afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
afterEach(() => jest.restoreAllMocks());

const look = (visitor, body = {}) => request(app).post('/api/first-look').set('X-Forwarded-For', visitor).send(body);
const meaning = (codes, problem) => codeMeanings(codes, problem).map((c) => [c.code, c.verified]);

test('known codes get their title and others say they were not checked', () => {
  expect(codeMeanings('p0301')).toEqual([{ code: 'P0301', meaning: 'Cylinder 1 Misfire Detected', verified: true }]);
  expect(codeMeanings('P1345')[0].meaning).toMatch(/maker defines/);
  expect(codeMeanings('P2FFF')[0].meaning).toMatch(/^Not verified/);
});

test('truck codes name the part only when two makers agree on it', () => {
  expect(codeMeanings('SPN 3216 FMI 4, spn 3226/FMI 13')).toEqual([
    { code: 'SPN 3216 FMI 4', meaning: 'Inlet NOx sensor, in the exhaust before the SCR catalyst. How it failed: voltage too low.', verified: true },
    { code: 'SPN 3226 FMI 13', meaning: 'Outlet NOx sensor, in the exhaust after the SCR catalyst. How it failed: out of calibration.', verified: true },
  ]);
  expect(codeMeanings('SPN 100')[0]).toEqual({ code: 'SPN 100', meaning: 'Engine oil pressure.', verified: true });
  expect(codeMeanings('SPN 520198 FMI 7')[0].meaning).toMatch(/^How it failed: .*Ask the shop which/);
  expect(codeMeanings('SPN 520198')[0]).toMatchObject({ verified: false });
  const names = require('../spnNames.json');
  expect(Object.values(names).every(({ name, makers }) => name && new Set(makers).size >= 2)).toBe(true);
});

test('model names in a sentence are not read as codes', () => {
  expect(meaning('', 'My C1500 shows P0420 and p0420')).toEqual([['P0420', true]]);
  expect(meaning('C1234', '')).toEqual([['C1234', false]]);
  expect(meaning('', '')).toEqual([]);
});

test('titles are complete and none is a placeholder', () => {
  expect(Object.keys(TITLES).length).toBeGreaterThan(1900);
  for (const [code, title] of Object.entries(TITLES)) {
    expect(code).toMatch(/^[PU][0-3][0-9A-F]{3}$/);
    expect(title).not.toMatch(/reserved|^$/i);
  }
});

test('answers without an order, stores nothing and does not log what was typed', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const res = await look('10.1.0.1', { equipmentType: 'hvac', make: 'Trane', errorCodes: 'P0420', problem: 'private words' });
  expect(res.status).toBe(200);
  expect(res.body.recalls).toMatchObject({ list: [], summary: expect.stringMatching(/not verified.*road vehicles/) });
  expect(res.body.codes).toHaveLength(1);
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/Trane|private words/);
});

test('odd input is not an error', async () => {
  for (const body of [{}, { make: { a: 1 }, errorCodes: 7, equipmentType: ['automotive'] }]) {
    const res = await look('10.1.0.2', body);
    expect(res.status).toBe(200);
    expect(res.body.codes).toEqual([]);
  }
});

test('one visitor is limited by the minute and by the day, and others are not', async () => {
  const start = Date.now();
  let minutes = 0;
  jest.spyOn(Date, 'now').mockImplementation(() => start + minutes * 61_000);
  let answered = 0;
  for (minutes = 0; minutes < 8; minutes += 1) {
    const codes = [];
    for (let i = 0; i < 14; i += 1) codes.push((await look('10.1.0.3')).status);
    if (minutes === 0) expect(codes.filter((c) => c === 200)).toHaveLength(12);
    answered += codes.filter((c) => c === 200).length;
  }
  expect(answered).toBe(60);
  expect((await look('10.1.0.3')).body.code).toBe('RATE_LIMITED');
  expect((await look('10.1.0.4')).status).toBe(200);
});

describe('checked truck code names in the paid report', () => {
  const { spnRule, spnSummary } = require('../firstLook.js');

  test('a reported code brings its checked name, whatever the shop calls it', () => {
    const rule = spnRule('SPN 3216 FMI 4 (aftertreatment 1 outlet NOx sensor)');
    expect(rule).toMatch(/SPN 3216: [^;.]*inlet/i);
    expect(rule).toContain('confirming the exact code and part the first check');
    expect(spnSummary('spn 3216 fmi 4')).toMatch(/SPN 3216/);
  });

  test('a code we have not checked, or no code, changes nothing', () => {
    for (const text of ['', 'Grinds when starting', 'SPN 999999 FMI 2', 'P0301']) {
      expect([spnRule(text), spnSummary(text)]).toEqual(['', '']);
    }
  });

  test('the same code twice is named once', () => {
    expect(spnRule('SPN 102 FMI 18 and SPN 102 FMI 4').match(/SPN 102:/g)).toHaveLength(1);
  });
});
