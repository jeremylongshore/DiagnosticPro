// Page one, checked against the nine saved reports from the production model.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { reportBrief } = require('../reportBrief.js');
const { parseFullAnalysis } = require('../reportSections.js');

const OUTPUTS = path.join(__dirname, '../../../../../tests/prompt-eval/outputs');
function saved(name) {
  const file = JSON.parse(fs.readFileSync(path.join(OUTPUTS, `v3-b__gpt-5.4__${name}.json`)));
  return parseFullAnalysis(file.text || file.output || file.content || file.report || file.response);
}

const CASES = [
  ['live-1', 'Cylinder 1 ignition coil weakness', 45, 'stop driving immediately'],
  ['mock-a', 'Intake/vacuum leak or MAF-related air-measurement error causing a true lean condition, with cylinder 1 misfiring first', 46, 'If the MIL is flashing at any point, stop driving'],
  ['mock-b', 'Moisture-related ignition or engine management electrical fault', 74, 'leave you stranded in traffic'],
  ['mock-c', 'Hot-failing fuel delivery/control component', 74, 'Do not continue repeated summer peak-load testing'],
  ['mock-d', 'Refrigerant metering/control problem involving the EEV or its sensor inputs', 76, 'high voltage'],
  ['mock-e', 'Aftermarket dash-cam power tap/splice causing intermittent power or network disturbance with localized overheating', 84, 'Do not keep using this 2021 Ford Transit'],
  ['mock-f', 'Contaminated or out-of-spec DEF from the recent bulk fill', 82, 'operational shutdown problem'],
  ['mock-g', 'Controller cabinet overheating due to degraded cooling fan and poor enclosure airflow', 42, 'do not run unattended'],
  ['mock-h', 'Catalyst efficiency fault on Bank 1, either true converter degradation or false reading from aged sensor data', 74, 'do not ignore it'],
];

test.each(CASES)('%s: cause, its own confidence, safety and first step', (name, cause, confidence, safety) => {
  const brief = reportBrief({}, saved(name));
  expect(brief.cause).toBe(cause);
  expect(brief.confidence).toBe(`AI confidence ${confidence}%`);
  expect(brief.safety).toContain(safety);
  expect(brief.next).toMatch(/^(Authorize|Stop driving) .+\.$/);
});

test.each([
  ['Primary cause: MAF sensor issue (85% confidence) due to lean codes.', 'MAF sensor issue', 85],
  ['**Primary Cause (85%)**: Expansion valve malfunction.', 'Expansion valve malfunction.', 85],
  ['**Cooling Fan Failure (85%)**: Noisy fan.', 'Cooling Fan Failure', 85],
])('reads the ranked form %s', (item, cause, confidence) => {
  expect(reportBrief({}, { likelyCausesRanked: [item] })).toMatchObject({ cause, confidence: `AI confidence ${confidence}%` });
});

test('without a ranked list, a safety note is still never the cause', () => {
  const brief = reportBrief({}, { primaryDiagnosis: '- Safety note: do not drive it.\n- Root cause: worn brake hose.\n- Confidence: 70%.' });
  expect(brief).toMatchObject({ cause: 'Worn brake hose.', safety: 'Do not drive it.', confidence: 'AI confidence 70%' });
});

test('a note that normal use is fine is neither a safety warning nor the cause', () => {
  const brief = reportBrief({}, { primaryDiagnosis: '- Use until repaired: nothing reported rules out normal use.\n- Worn blower resistor.' });
  expect(brief).toMatchObject({ cause: 'Worn blower resistor.', safety: '' });
});

test('no safety note means no safety field', () => {
  expect(reportBrief({}, { primaryDiagnosis: '- Root cause: worn belt.' }).safety).toBe('');
});

(process.env.CI || !spawnSync('pdftotext', ['-v']).error ? test : test.skip)('the fallback PDF keeps page one on one page', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpro-brief-'));
  process.env.PDF_ENGINE = 'pdfkit';
  try {
    const { generateDiagnosticProPDF } = require('../reportPdfProduction.js');
    for (const [name] of CASES) {
      const out = path.join(dir, `${name}.pdf`);
      await generateDiagnosticProPDF({ id: 'diag_1', make: 'Ford', model: 'F-150' }, saved(name), out);
      const first = execFileSync('pdftotext', ['-l', '1', out, '-']).toString();
      for (const text of ['Likely cause', 'Safety', 'First step', 'Next Steps Summary']) expect(first).toContain(text);
    }
  } finally {
    delete process.env.PDF_ENGINE;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}, 60_000);
