const { SECTIONS, parseFullAnalysis, missingSections } = require('../reportSections.js');
const { completeReport } = require('./helpers/complete-report.js');

test('a complete report has nothing missing', () => {
  expect(missingSections(completeReport())).toEqual([]);
  expect(Object.keys(parseFullAnalysis(completeReport()))).toHaveLength(15);
});

test('names every section a cut-off reply lacks', () => {
  const cut = completeReport().split('\n\n').slice(0, 12).join('\n\n');
  expect(missingSections(cut)).toEqual(['RECOMMENDATIONS', 'SOURCE VERIFICATION', 'NEXT STEPS SUMMARY']);
});

test('a heading with no body counts as missing', () => {
  expect(missingSections(completeReport().replace('- Canned body for section 6.', ''))).toEqual(['COST BREAKDOWN']);
});

test.each(['', '   ', null, undefined, 42])('an empty reply (%p) is missing everything', (reply) => {
  expect(missingSections(reply)).toHaveLength(SECTIONS.length);
});

test('a numbered list inside a section stays in that section', () => {
  const report = completeReport().replace('- Canned body for section 2.', '1. Weak pump\n2. Vacuum leak\n3. Clogged filter');
  expect(parseFullAnalysis(report).differentialDiagnosis).toEqual(['Weak pump', 'Vacuum leak', 'Clogged filter']);
  expect(missingSections(report)).toEqual([]);
});

test.each([
  ['## 4. Questions for Your Shop'],
  ['**4. QUESTIONS FOR YOUR SHOP**'],
  ['4. SHOP INTERROGATION'],
  ['### 4. Questions to ask the shop'],
])('accepts the heading style %s', (heading) => {
  expect(missingSections(completeReport().replace('4. QUESTIONS FOR YOUR SHOP', heading))).toEqual([]);
});
