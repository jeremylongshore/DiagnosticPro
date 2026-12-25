const fs = require('fs');
const path = require('path');
const { withOneConfidence } = require('../reportBrief');

const report = (stated, ranked = '- Primary cause: Plugged pressure tubes — 38% confidence. Reasoning.') =>
  `1. PRIMARY DIAGNOSIS\n- The filter is 90% full.\n- ${stated}\n\n12. LIKELY CAUSES (RANKED)\n${ranked}\n- Excess soot — 34% confidence.`;

test.each([
  ['Confidence: 74%.', 'Confidence: 38%.'],
  ['**Confidence:** 74%', '**Confidence:** 38%'],
  ['Confidence level: 74.5%', 'Confidence level: 38%'],
  ['We say this with 74% confidence.', 'We say this with 38% confidence.'],
])('section 1 repeats the ranked figure: %s', (stated, expected) => {
  expect(withOneConfidence(report(stated))).toBe(report(expected));
});

test('nothing changes when the ranked list has no figure', () => {
  const text = report('Confidence: 74%.', '- Plugged pressure tubes. No figure.');
  expect(withOneConfidence(text)).toBe(text);
});

test.each(['semi', 'outboard', 'hvac'])('the public %s sample states one figure for its top cause', (name) => {
  const sample = JSON.parse(fs.readFileSync(path.join(__dirname, `../../../../frontend/src/src/data/samples/${name}.json`), 'utf8'));
  const top = sample.plan.causes[0].confidence;
  expect(sample.brief.confidence).toBe(`AI confidence ${top}%`);
  expect(JSON.stringify(sample.sections.primaryDiagnosis)).toContain(`onfidence: ${top}%`);
});
