// Every dollar figure in a report says whether the customer gave it to us or
// the AI estimated it.
const { withPriceBasis, givenPrices, laborRate } = require('../priceBasis');
const { buildCustomerDataBlock } = require('../evidence/promptEvidence');
const { parseFullAnalysis } = require('../reportSections');
const { completeReport } = require('./helpers/complete-report');

const payload = {
  make: 'Ford', model: 'F-150', mileageHours: '1,200', shopQuoteAmount: '1450', problemDescription: 'Paid $90 for a scan.',
  quoteLines: { lines: [{ item: 'Coil', amount: 312.5 }, { item: 'Discount', amount: -40 }], total: 1450 }, shopLaborRate: '140',
};
const given = givenPrices(buildCustomerDataBlock(payload), payload);

test.each([
  ['Testing runs $65–95 online.', 'Testing runs $65–95 est. online.'],
  ['Expect $700 to $1,600.', 'Expect $700 to $1,600 est.'],
  ['At $130–175/hr that is $60-$140, fair.', 'At $130–175/hr est. that is $60-$140 est., fair.'],
  ['**$400+** or "$250."', '**$400+ est.** or "$250 est."'],
  ['The $1,450 quote, the $312.50 coil, the $40 discount and the $90 scan.', 'The $1,450 quote, the $312.50 coil, the $40 discount and the $90 scan.'],
  ['Labor at $140 per hour.', 'Labor at $140 per hour.'],
  ['A $150 part and a $1,200 repair.', 'A $150 est. part and a $1,200 est. repair.'],
  ['Between $1,450 and $2,000 total.', 'Between $1,450 and $2,000 est. total.'],
  ['It is $80, 10-15% more, Mode $06.', 'It is $80 est., 10-15% more, Mode $06.'],
])('%s', (line, expected) => {
  expect(withPriceBasis(line, given)).toBe(expected);
  expect(withPriceBasis(expected, given)).toBe(expected);
});

test('the cost section explains the mark, and all 15 sections survive', () => {
  const report = withPriceBasis(completeReport(), given);
  const sections = parseFullAnalysis(report);
  expect(Object.keys(sections)).toHaveLength(15);
  expect(sections.costBreakdown[0]).toMatch(/^“est\.” marks our AI’s estimate/);
  expect(report.match(/“est\.” marks/g)).toHaveLength(1);
});

test('a labor rate reaches the report only when it is believable', () => {
  expect(['165', '$142.50', '', 'abc', '3', '5000', undefined].map(laborRate)).toEqual([165, 142.5, null, null, null, null, null]);
  expect(buildCustomerDataBlock(payload)).toContain('- Shop Labor Rate: $140 per hour.');
  expect(buildCustomerDataBlock({ ...payload, shopLaborRate: '' })).not.toContain('Labor Rate');
});
