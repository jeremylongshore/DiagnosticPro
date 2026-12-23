// Customer and model text must reach the PDF as text, never as instructions.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const {
  buildReportMarkdown, canRenderWhiteglove, generateWhiteglovePDF, renderWhiteglovePdf, SECTION_ORDER,
} = require('../reportWhiteglove.js');

const live = canRenderWhiteglove() ? test : test.skip;
// CI installs pandoc (not TeX) and must never skip the escaping check.
const withPandoc = process.env.CI || !spawnSync('pandoc', ['--version']).error ? test : test.skip;
const CANARY = 'CANARYFILE12345';
let dir;
let canary;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpro-sec-'));
  canary = path.join(dir, 'canary.txt');
  fs.writeFileSync(canary, CANARY);
});

function attacks() {
  const input = `\\input{${canary}}`;
  return [
    input,
    `$${input}$`,
    `$$${input}$$`,
    `\`${input}\`{=latex}`,
    `\`\`\`{=latex}\n${input}\n\`\`\``,
    `~~~ {=latex}\n${input}\n~~~`,
    `\\begin{dproattack}\n${input}\n\\end{dproattack}`,
    `---\nheader-includes: |\n  ${input}\n---`,
    `foo_bar\n\n${input}\n\n`,
    `foo_bar\r\r${input}\r\r`,
    `<div>${input}</div>`,
  ];
}

function everyField(text) {
  const fields = ['id', 'full_name', 'email', 'phone', 'equipment_type', 'make', 'model', 'year',
    'serial_number', 'mileage_hours', 'when_started', 'frequency', 'urgency_level',
    'location_environment', 'usage_pattern', 'shop_quote_amount', 'shop_recommendation',
    'problem_description', 'previous_repairs', 'troubleshooting_steps'];
  return {
    submission: {
      ...Object.fromEntries(fields.map((f) => [f, text])), symptoms: [text], error_codes: [text],
    },
    analysis: Object.fromEntries(SECTION_ORDER.map(([key], i) => [key, i % 2 ? [text] : text])),
  };
}

const textOf = (pdf) => execFileSync('pdftotext', [pdf, '-']).toString();

describe('report text is data', () => {
  withPandoc('no field can emit raw TeX, math, or an image load', () => {
    const png = path.join(dir, 'secret.png');
    for (const attack of [...attacks(), `![x](${png})`, `![x][y]\n\n[y]: ${png}`]) {
      const { submission, analysis } = everyField(attack);
      const md = buildReportMarkdown(submission, analysis);
      const tex = execFileSync('pandoc', ['--from=markdown-yaml_metadata_block-raw_html', '-t', 'latex'],
        { input: md }).toString();
      expect(tex).not.toContain('\\input{');
      expect(tex).not.toContain('\\includegraphics');
      expect(tex).not.toContain('\\begin{dproattack}');
    }
  }, 60_000);

  live('a report carrying every attack renders without the file contents', async () => {
    const { submission, analysis } = everyField(attacks().join('\n\n'));
    const out = path.join(dir, 'attack.pdf');
    await generateWhiteglovePDF(submission, analysis, out);
    expect(textOf(out)).not.toContain(CANARY);
  }, 120_000);

  live('raw TeX cannot read outside its folder or see server secrets, even if escaping fails', async () => {
    process.env.DPRO_TEST_SECRET = 'SECRETENV98765';
    const probe = async (name, tex) => {
      const out = path.join(dir, name);
      try {
        await renderWhiteglovePdf(`# Probe\n\n${'Filler text. '.repeat(40)}\n\n${tex}\n`, out);
      } catch {
        return '';
      }
      return textOf(out);
    };
    try {
      expect(await probe('file.pdf', `\\input{${canary}}`)).not.toContain(CANARY);
      expect(await probe('env.pdf', '\\input{/proc/self/environ}')).not.toContain('SECRETENV98765');
    } finally {
      delete process.env.DPRO_TEST_SECRET;
    }
  }, 120_000);

  live('ordinary Windows paths, prices and emphasis print as written', async () => {
    const { submission, analysis } = everyField('Log at C:\\temp\\scan, quoted $310-$420 & 5% off. **Check first**');
    const out = path.join(dir, 'plain.pdf');
    await generateWhiteglovePDF(submission, analysis, out);
    const text = textOf(out).replace(/\s+/g, ' ');
    expect(text).toContain('C:\\temp\\scan');
    expect(text).toContain('$310-$420 & 5% off');
  }, 120_000);
});

test('falls back to pdfkit when typesetting fails', async () => {
  jest.resetModules();
  const mockOrder = SECTION_ORDER;
  jest.doMock('../reportWhiteglove.js', () => ({
    SECTION_ORDER: mockOrder,
    canRenderWhiteglove: () => true,
    generateWhiteglovePDF: async () => { throw new Error('pandoc failed (43)'); },
  }));
  const { generateDiagnosticProPDF } = require('../reportPdfProduction.js');
  const out = path.join(dir, 'fallback.pdf');
  const analysis = Object.fromEntries(SECTION_ORDER.map(([key]) => [key, ['Check the coil.']]));
  const result = await generateDiagnosticProPDF({ id: 'diag_1', make: 'Ford' }, analysis, out);
  expect(result.engine).toBe('pdfkit');
  expect(result.bytes).toBeGreaterThan(1000);
}, 30_000);
