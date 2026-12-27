// The report's decision as data: only what the customer or the report states
// gets through, and an unusable reply gives no plan instead of a wrong one.
const { PLAN_SCHEMA, checkPlan, makePlan } = require('../reportPlan.js');

const report = 'Starter failure: 55% confidence. Weak battery: 30% confidence. Fair labor is $180.';
const customer = '- Shop Quote: $740\nStarter assembly 490.00\nLabor $250';
const raw = (over = {}) => ({
  decision: 'hold', headline: "Don't approve the starter yet.", why: 'A click does not prove it is bad.', safety: '',
  causes: [{ name: 'Failed starter', confidence: 55, why: 'Clicks.' }, { name: 'Weak battery', confidence: 31, why: 'Clicks.' }],
  tests: [{ name: 'Battery load test', why: 'Cheap.', how: 'Above 9.6 V under load.', pass: { label: 'Passed', means: 'Next test.' }, fail: { label: 'Failed', means: 'Fix the battery.' } }],
  quote: [
    { item: 'Starter assembly', amount: 490, verdict: 'ask', ask: 'New or rebuilt?' },
    { item: 'Labor', amount: 250, verdict: 'ask', ask: 'How many hours?' },
  ],
  message: 'Please load-test the battery first.', ...over,
});
const check = (over, facts = {}) => checkPlan(raw(over), { report, customer, quotedTotal: '$740', ...facts });

test('keeps stated percentages and drops one the report never gave', () => {
  expect(check().causes.map((c) => c.confidence)).toEqual([55, null]);
});

test('a percentage the report gives to two causes together is shown for neither', () => {
  const causes = [['Plugs', 46], ['Oil in the tube', 20], ['Injector', 20]].map(([name, confidence]) => ({ name, confidence, why: 'Why.' }));
  const read = (said) => check({ causes }, { report: `Plugs: 46%. Oil or injector: 20%${said}.` }).causes.map((c) => c.confidence);
  expect(read(' combined confidence')).toEqual([46, null, null]);
  expect(read('')).toEqual([46, 20, 20]);
});

test('drops an amount the customer never gave, even one from the report', () => {
  const plan = check({ quote: [{ item: 'Labor', amount: 180, verdict: 'supported', ask: '' }] });
  expect(plan.quote[0].amount).toBeNull();
  expect(plan.money).toEqual({ total: 740, supported: 0, hold: 740 });
});

test('splits the quote into supported and on hold', () => {
  const quote = raw().quote;
  quote[1].verdict = 'supported';
  expect(check({ quote }).money).toEqual({ total: 740, supported: 250, hold: 490 });
  expect(check({ quote }, { quotedTotal: '' }).money.total).toBe(740);
});

test('shows no money when the quote is a range, missing a price or does not add up', () => {
  expect(check({ quote: [] }, { quotedTotal: '$400-600' }).money).toBeNull();
  expect(check({ quote: [{ item: 'Starter', amount: null, verdict: 'ask', ask: '' }] }, { quotedTotal: '' }).money).toBeNull();
  expect(check({}, { quotedTotal: '$500' }).money).toBeNull();
});

test('the quote total is not counted as another item', () => {
  const quote = [...raw().quote, { item: 'All work', amount: 740, verdict: 'ask', ask: '' }];
  expect(check({ quote })).toMatchObject({ quote: [{ amount: 490 }, { amount: 250 }], money: { total: 740, hold: 740 } });
  expect(check({ quote: quote.slice(2) }).quote).toHaveLength(1);
});

test('an unusable reply gives no plan', () => {
  expect(check({ tests: [] })).toBeNull();
  expect(check({ headline: '' })).toBeNull();
  expect(check({ decision: 'buy it' })).toBeNull();
  expect(checkPlan(null, { report, customer })).toBeNull();
});

test('asks for the strict schema and rejects a reply that is not JSON', async () => {
  const complete = jest.fn().mockResolvedValue(JSON.stringify(raw()));
  expect(await makePlan({ complete, report, customer, quotedTotal: '$740' })).toMatchObject({ version: 1, decision: 'hold' });
  expect(complete.mock.calls[0][1].json_schema).toMatchObject({ strict: true, schema: PLAN_SCHEMA });
  await expect(makePlan({ complete: async () => 'Sorry', report, customer })).rejects.toThrow();
});
