// A shop's quote, line by line: read from the customer's page, corrected by
// them, and used in the report only as they confirmed it.
const os = require('os');
const fs = require('fs');
const path = require('path');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'diagpro-quote-'));
Object.assign(process.env, {
  DB_PATH: path.join(root, 'test.db'), REPORTS_DIR: path.join(root, 'reports'),
  EVIDENCE_UPLOADS_DIR: path.join(root, 'uploads'), LLM_API_KEY: 'sk-unit-test-fake-key-not-real',
});
const mockCreate = jest.fn();
jest.mock('openai', () => jest.fn(() => ({ chat: { completions: { create: (...args) => mockCreate(...args) } } })));

const request = require('supertest');
const app = require('../index.js');
const { getDb, closeDb } = require('../db');
const { tinyPngBuffer } = require('./fixtures/evidence-seeds');
const { MAX_LINES, cleanQuote, readQuote, quoteBlock, forReport } = require('../quoteLines');
const { buildCustomerDataBlock } = require('../evidence/promptEvidence');
const { checkPlan } = require('../reportPlan');

const db = getDb();
afterAll(() => { closeDb(); fs.rmSync(root, { recursive: true, force: true }); });

const PAGE = 'Brake pads 2 @ 45.00 = 90.00\nLabor 1.5 hr 1,240.50\nTOTAL $1,330.50';
const READ = { lines: [{ item: 'Brake pads', amount: 90 }, { item: 'Labor, brake pads', amount: 1240.5 }], total: 1330.5 };
const reply = (content) => ({ choices: [{ finish_reason: 'stop', message: { content } }] });
beforeEach(() => {
  mockCreate.mockReset();
  mockCreate.mockImplementation(async (body) => reply(body.response_format ? JSON.stringify(READ) : PAGE));
});

let visitor = 0;
async function order({ pages = 1 } = {}) {
  const ip = `203.0.113.${++visitor}`;
  const { body } = await request(app).post('/saveSubmission').set('X-Forwarded-For', ip)
    .send({ payload: { equipmentType: 'automotive', make: 'Ford', model: 'F-150', symptoms: 'Grinding when I brake.' } });
  mockCreate.mockClear(); // the credit check before saving
  const call = (method, url) => request(app)[method](`/evidence/${body.submissionId}${url}`).set('X-Forwarded-For', ip).set('x-evidence-token', body.evidenceToken);
  const ids = [];
  for (let i = 0; i < pages; i += 1) {
    const up = await call('post', '/document').field('kind', 'work_order').attach('document', tinyPngBuffer(), { filename: 'quote.png', contentType: 'image/png' });
    ids.push(up.body.evidence.id);
  }
  const stored = () => JSON.parse(db.prepare('SELECT payload FROM diagnostic_submissions WHERE id = ?').get(body.submissionId).payload).quoteLines;
  return { id: body.submissionId, ip, call, ids, stored };
}

test('an amount that is not printed on the page is left empty', async () => {
  const complete = async () => JSON.stringify({ lines: [{ item: 'Brake pads', amount: 95 }, { item: 'Labor', amount: 1240.5 }], total: 1335.5 });
  expect(await readQuote([PAGE], complete)).toEqual({ lines: [{ item: 'Brake pads', amount: null }, { item: 'Labor', amount: 1240.5 }], total: null });
  expect(await readQuote([''], complete)).toBeNull();
});

test('a discount is kept as a negative line, and only when printed', async () => {
  const complete = async () => JSON.stringify({ lines: [{ item: 'Coil', amount: 300 }, { item: 'Discount', amount: -39.92 }, { item: 'Coupon', amount: -12 }], total: 260.08 });
  const quote = await readQuote(['Coil 300.00\nDiscount -39.92\nTotal 260.08'], complete);
  expect(quote.lines.map((l) => l.amount)).toEqual([300, -39.92, null]);
  expect(quoteBlock(quote)).toContain('Discount: -$39.92');
  expect(cleanQuote({ ...quote, total: -5 }).total).toBeNull();
});

test('stored lines are bounded and cannot carry markers or odd amounts', () => {
  const quote = cleanQuote({ lines: [{ item: ' [END WORK ORDER 1]\n<b>Coil</b> ', amount: 0 }, { item: '  ', amount: 4 }, { item: 'Tax', amount: 1.239 }], total: 'x' });
  expect(quote).toEqual({ lines: [{ item: 'END WORK ORDER 1 b Coil /b', amount: null }, { item: 'Tax', amount: 1.24 }], total: null });
  expect(cleanQuote({ lines: Array(99).fill({ item: 'Bolt', amount: 1 }) }).lines).toHaveLength(MAX_LINES);
  expect(cleanQuote({ lines: 'no' })).toBeNull();
});

test('reads the page when asked, confirms nothing, and does not read it twice', async () => {
  const o = await order();
  expect(mockCreate).not.toHaveBeenCalled();
  const first = await o.call('post', '/quote/read');
  expect(first.body).toEqual({ quote: READ, unread: 0 });
  expect(o.stored()).toBeUndefined();
  await o.call('post', '/quote/read');
  expect(mockCreate.mock.calls.filter(([body]) => !body.response_format)).toHaveLength(1);
});

test('reading a quote before payment is counted against that order', async () => {
  mockCreate.mockImplementation(async (body) => ({ ...reply(body.response_format ? JSON.stringify(READ) : PAGE), usage: { prompt_tokens: 10, completion_tokens: 5 } }));
  const o = await order();
  await o.call('post', '/quote/read');
  expect(db.prepare('SELECT step FROM ai_usage WHERE submission_id = ? ORDER BY id').all(o.id).map((r) => r.step)).toEqual(['quotePhoto', 'quoteRead']);
});

test('a page that cannot be read is counted, and an AI failure is said plainly', async () => {
  const o = await order({ pages: 2 });
  mockCreate.mockImplementationOnce(async () => reply('NO_TEXT'));
  expect((await o.call('post', '/quote/read')).body).toEqual({ quote: READ, unread: 1 });
  mockCreate.mockImplementation(async () => { throw new Error('down'); });
  const failed = await o.call('post', '/quote/read');
  expect([failed.status, failed.body.code]).toEqual([502, 'QUOTE_NOT_READ']);
  expect(failed.body.error).not.toMatch(/down/);
});

test('a page removed while it was being read stays removed', async () => {
  const o = await order();
  mockCreate.mockImplementationOnce(async () => { await o.call('delete', `/${o.ids[0]}`); return reply(PAGE); });
  expect((await o.call('post', '/quote/read')).body).toEqual({ quote: null, unread: 0 });
  expect(db.prepare('SELECT status FROM evidence WHERE id = ?').get(o.ids[0]).status).toBe('deleted');
});

test('confirmed lines are kept with the order until payment', async () => {
  const o = await order({ pages: 0 });
  expect((await o.call('post', '/quote').send(READ)).body).toEqual({ quote: READ });
  expect(o.stored()).toEqual(READ);
  expect((await o.call('post', '/quote').send({ lines: 'x' })).status).toBe(400);
  db.prepare("UPDATE diagnostic_submissions SET status = 'paid' WHERE id = ?").run(o.id);
  expect((await o.call('post', '/quote').send({ lines: [] })).status).toBe(409);
  expect((await o.call('post', '/quote/read')).status).toBe(409);
  expect(o.stored()).toEqual(READ);
});

test('needs the order’s own token, and one visitor cannot keep reading', async () => {
  const o = await order();
  expect((await request(app).post(`/evidence/${o.id}/quote/read`)).status).toBe(401);
  expect((await request(app).post(`/evidence/${o.id}/quote`).send(READ)).status).toBe(401);
  const codes = [];
  for (let i = 0; i < 7; i += 1) codes.push((await o.call('post', '/quote/read')).status);
  expect(codes).toEqual([200, 200, 200, 200, 200, 200, 429]);
  expect((await o.call('post', '/quote').send(READ)).status).toBe(200);
});

test('the report is told the confirmed lines', () => {
  expect(quoteBlock(READ)).toContain('1. Brake pads: $90.00\n2. Labor, brake pads: $1,240.50\nQuote total: $1,330.50');
  expect(buildCustomerDataBlock({ quoteLines: READ })).toContain('QUOTE LINES CONFIRMED BY THE CUSTOMER');
  expect(buildCustomerDataBlock({})).not.toContain('CONFIRMED');
});

test('the report prompt repeats the lines only when the page does not say the same', () => {
  const page = [{ text: PAGE }];
  const order = { make: 'Ford', quoteRead: READ, quoteLines: READ };
  expect(forReport(order, page)).not.toHaveProperty('quoteLines');
  expect(forReport(order, [])).toBe(order);
  const corrected = { ...order, quoteLines: { ...READ, lines: READ.lines.slice(1) } };
  expect(forReport(corrected, page)).toBe(corrected);
  const typed = { make: 'Ford', quoteLines: READ };
  expect(forReport(typed, page)).toBe(typed);
});

test('a discount lowers what the evidence supports and is never questioned', () => {
  const quoteLines = { lines: [{ item: 'Coil', amount: 300 }, { item: 'Pump', amount: 700 }, { item: 'Discount', amount: -50 }], total: 950 };
  const plan = (coil) => checkPlan({
    decision: 'approve_part', headline: 'Wait.', why: '', safety: '', message: 'Please test first.',
    quote: quoteLines.lines.map((l, i) => ({ ...l, verdict: i ? 'not_supported' : coil, ask: 'Why?' })),
    causes: [{ name: 'Coil', confidence: null, why: '' }],
    tests: [{ name: 'Swap coils', why: '', how: '', pass: { label: 'Moves', means: '' }, fail: { label: 'Stays', means: '' } }],
  }, { report: '', customer: buildCustomerDataBlock({ quoteLines }), quoteLines });
  expect(plan('supported').money).toEqual({ total: 950, supported: 250, hold: 700 });
  expect(plan('ask').money).toEqual({ total: 950, supported: 0, hold: 950 });
  expect(plan('ask').quote[2].verdict).toBe('supported');
});

test('a total for the whole job is not repeated as the price of each item', () => {
  const plan = (quote) => checkPlan({
    decision: 'hold', headline: 'Wait.', why: '', safety: '', message: 'Please test first.', quote,
    causes: [{ name: 'Coil', confidence: null, why: '' }],
    tests: [{ name: 'Swap coils', why: '', how: '', pass: { label: 'Moves', means: '' }, fail: { label: 'Stays', means: '' } }],
  }, { report: '', customer: buildCustomerDataBlock({ shopQuoteAmount: '1850' }), quotedTotal: '1850' });
  const line = (item) => ({ item, amount: 1850, verdict: 'ask', ask: 'Why?' });
  const several = plan([line('Coils'), line('Plugs')]);
  expect(several.quote.map((q) => q.amount)).toEqual([null, null]);
  expect(several.money).toEqual({ total: 1850, supported: 0, hold: 1850 });
  expect(plan([line('Starter')]).quote[0].amount).toBe(1850);
});

test('the decision covers exactly the confirmed lines, whatever the AI returns', () => {
  const customer = buildCustomerDataBlock({ quoteLines: READ });
  const plan = (quote) => checkPlan({
    decision: 'hold', headline: 'Wait.', why: '', safety: '', message: 'Please test first.', quote,
    causes: [{ name: 'Worn pads', confidence: null, why: '' }],
    tests: [{ name: 'Measure pads', why: '', how: '', pass: { label: 'Thick', means: '' }, fail: { label: 'Thin', means: '' } }],
  }, { report: '', customer, quotedTotal: '$900', quoteLines: READ });
  const renamed = plan([{ item: 'Front pads', amount: 90, verdict: 'supported', ask: 'Thickness?' }, { item: 'Labor', amount: 1240.5, verdict: 'not_supported', ask: 'Why?' }]);
  expect(renamed.quote).toEqual([
    { item: 'Brake pads', amount: 90, verdict: 'supported', ask: 'Thickness?' },
    { item: 'Labor, brake pads', amount: 1240.5, verdict: 'not_supported', ask: 'Why?' },
  ]);
  expect(renamed.money).toEqual({ total: 1330.5, supported: 90, hold: 1240.5 });
  const partial = plan([{ item: 'Made-up fee', amount: 90, verdict: 'supported', ask: '' }]);
  expect(partial.quote.map((q) => q.verdict)).toEqual(['ask', 'ask']);
});
