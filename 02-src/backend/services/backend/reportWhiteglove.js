/**
 * Whiteglove-grade diagnostic PDF renderer.
 *
 * Matches /whiteglove-pdf standards (booktabs tables, titlesec spacing,
 * widow/orphan penalties, emoji strip, 12pt US Letter, 0.8in margins) by
 * building markdown from the analysis object and rendering via
 * pandoc + xelatex (or tectonic when PDF_ENGINE=tectonic).
 *
 * Runtime deps (in container or host): pandoc, xelatex|tectonic, python3.
 */

const { reportBrief } = require('./reportBrief');
const { guideBlocks, sectionGroups } = require('./diyGuide');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile, execFileSync } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const SECTION_ORDER = [
  ['primaryDiagnosis', '1. Primary Diagnosis'],
  ['differentialDiagnosis', '2. Differential Diagnosis'],
  ['diagnosticVerification', '3. Diagnostic Verification'],
  ['shopInterrogation', '4. Questions For Your Shop'],
  ['conversationScripting', '5. Conversation Scripting'],
  ['costBreakdown', '6. Cost Breakdown'],
  ['ripoffDetection', '7. Reviewing The Quote'],
  ['authorizationGuide', '8. Authorization Guide'],
  ['technicalEducation', '9. Technical Education'],
  ['oemPartsStrategy', '10. OEM Parts Strategy'],
  ['negotiationTactics', '11. Negotiation Tactics'],
  ['likelyCausesRanked', '12. Likely Causes (Ranked)'],
  ['recommendations', '13. Recommendations'],
  ['sourceVerification', '14. Source Verification'],
  ['nextStepsSummary', '15. Next Steps Summary'],
];

function which(cmd) {
  try {
    const out = execFileSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' }).trim();
    return out || null;
  } catch {
    return null;
  }
}

function canRenderWhiteglove() {
  if (process.env.PDF_ENGINE === 'pdfkit') return false;
  if (!which('pandoc') || !which('python3')) return false;
  const engine = process.env.PDF_ENGINE || 'xelatex';
  if (engine === 'tectonic') return Boolean(which('tectonic'));
  return Boolean(which('xelatex'));
}

function cleanText(s) {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

// Customer and model text is data. The template around it needs raw TeX, so
// pandoc must keep that extension on; escaping here is what stops the text from
// reaching LaTeX as commands (\input, math), raw blocks ({=latex}) or local
// and remote image loads. Ordinary emphasis and lists still render.
function escapeMd(s) {
  return cleanText(s)
    .replace(/[\\${}<]/g, '\\$&')
    .replace(/!\[/g, '\\!\\[')
    .replace(/^([ \t]*)(-{3,}|\.{3})[ \t]*$/gm, '$1\\$2');
}

function asBulletBlock(content) {
  if (Array.isArray(content)) {
    return content
      .map((item) => `- ${escapeMd(item).replace(/^\s*[-*•]\s*/, '')}`)
      .filter((line) => line.length > 2)
      .join('\n');
  }
  const text = escapeMd(content);
  if (!text) return '_No content provided._';
  // Already bullet-ish lines from the LLM
  if (/^[-*•]|\n[-*•]/.test(text) || /^\d+\./.test(text)) {
    return text
      .split('\n')
      .map((line) => {
        const t = line.trim();
        if (!t) return '';
        if (/^[-*•]/.test(t) || /^\d+\./.test(t)) return t.replace(/^[-*•]\s*/, '- ');
        return `- ${t}`;
      })
      .filter(Boolean)
      .join('\n');
  }
  return text;
}

function asNarrative(content) {
  if (Array.isArray(content)) return asBulletBlock(content);
  const text = escapeMd(content);
  return text || '_No content provided._';
}

function fieldRow(label, value) {
  // One line only: a line break would end the table row and its code span.
  const v = cleanText(value).replace(/\s+/g, ' ');
  if (!v) return null;
  // Protect IDs / emails / serials so pandoc does not treat `_` as emphasis
  // (which produced "qa spacing kenworth" style broken text in the PDF).
  const needsCode = /[_@\\/]/.test(v) || /^diag_|^cs_|^sample_|^qa_/.test(v);
  const cell = needsCode
    ? `\`${v.replace(/`/g, "'")}\``
    : escapeMd(v).replace(/\|/g, '\\|');
  return `| ${label} | ${cell} |`;
}

/**
 * Build whiteglove-oriented markdown for one diagnostic report.
 */
function buildReportMarkdown(submission, analysis) {
  const id = submission?.id || 'unknown';
  const date = new Date().toISOString().slice(0, 10);
  const equip = [submission?.year, submission?.make, submission?.model]
    .filter(Boolean)
    .join(' ');

  const lines = [];
  const brief = reportBrief(submission, analysis);
  const guide = analysis?.guide;
  const groups = sectionGroups(SECTION_ORDER, guide);
  const plain = text => text.replace(/[\\`*_{}[\]<>$#|~^]/g, '\\$&').replace(/\s+/g, ' ');
  lines.push(`\\hypersetup{colorlinks=true,linkcolor=copper${guide ? ',urlcolor=copper' : ''}}`, '', '# DiagnosticPro Report', '');
  lines.push('\\renewcommand{\\reportid}{' + brief.ref + '}', '');
  lines.push(`**${plain(brief.machine)}** · ${date}`, '');
  lines.push('## Likely cause', '', '\\begingroup\\LARGE\\raggedright', '',
    plain(brief.cause), '', '\\par\\endgroup', '', '\\begingroup\\Large', '', `**${brief.confidence}**`, '', '\\par\\endgroup', '');
  if (brief.safety) {
    lines.push('## Safety', '', '\\begingroup\\large\\raggedright', '', plain(brief.safety), '', '\\par\\endgroup', '');
  }
  lines.push('## First step', '', '\\begingroup\\Large\\raggedright', '',
    plain(guide ? `Start with safe check 1, ${guide.checks[0].name}, before you buy any parts.` : brief.next), '', '\\par\\endgroup', '');
  lines.push('\\begingroup\\Large', '', '' + (guide
    ? '**[Fix it yourself](#fix-it-yourself)** · **[If you take it to a shop](#shopInterrogation)**'
    : '**[Repair costs](#costBreakdown)** · **[Shop questions](#shopInterrogation)** · **[Next steps](#nextStepsSummary)**'), '', '\\par\\endgroup', '');
  lines.push(guide
    ? 'Written by AI from what you told us. Nobody has inspected the machine.'
    : 'AI second opinion. Confirm the findings with a qualified technician before approving work.', '');
  lines.push('## Report index', '', '\\reportindexstart', '');
  if (guide) lines.push('[Fix it yourself](#fix-it-yourself)  ');
  for (const [key, title] of groups.flatMap(([, sections]) => sections)) {
    lines.push(`[${title}](#${key})  `);
  }
  lines.push('', '\\reportindexend', '', '\\clearpage', '');
  if (guide) {
    lines.push('# Fix it yourself {#fix-it-yourself}', '');
    for (const { title, text = [], items = [], steps = [], after = [], link } of guideBlocks(guide)) {
      lines.push('\\Needspace{9\\baselineskip}', '', `## ${plain(title)}`, '');
      const labelled = (line) => plain(line).replace(/^([A-Z][a-z ]{3,16}):/, '**$1:**');
      for (const line of text) lines.push(labelled(line), '');
      if (items.length) lines.push(...items.map((item) => `- ${plain(item).replace(/^[^.]+\.(?= )/, '**$&**')}`), '');
      if (steps.length) lines.push(...steps.map((step, i) => `${i + 1}. ${plain(step)}`), '');
      for (const line of after) lines.push(labelled(line), '');
      if (link) lines.push(`[${link.label}](${link.url})`, '');
    }
    lines.push('\\clearpage', '');
  }
  lines.push('## Customer & equipment summary');
  lines.push('');
  // Single whiteglove caption (booktabs longtable). Do not also rely on the
  // preamble auto-"Table N." injector when an explicit caption is present —
  // that produced a doubled "Table 1." label on page 1.
  lines.push(': Equipment and intake fields provided with this submission.');
  lines.push('');
  lines.push('| Field | Value |');
  lines.push('| --- | --- |');

  const rows = [
    fieldRow('Submission ID', id),
    fieldRow('Customer', submission?.full_name),
    fieldRow('Equipment type', submission?.equipment_type),
    fieldRow('Make / model / year', equip),
    fieldRow('Serial', submission?.serial_number),
    fieldRow('Mileage / hours', submission?.mileage_hours),
    fieldRow('When started', submission?.when_started),
    fieldRow('Frequency', submission?.frequency),
    fieldRow('Urgency', submission?.urgency_level),
    fieldRow('Environment', submission?.location_environment),
    fieldRow('Usage', submission?.usage_pattern),
    fieldRow('Shop quote', submission?.shop_quote_amount),
    fieldRow('Shop recommendation', submission?.shop_recommendation),
  ].filter(Boolean);
  lines.push(...rows);
  lines.push('');

  if (submission?.problem_description) {
    lines.push('### Problem description');
    lines.push('');
    lines.push(asNarrative(submission.problem_description));
    lines.push('');
  }

  if (submission?.symptoms?.length) {
    lines.push('### Reported symptoms');
    lines.push('');
    lines.push(asBulletBlock(submission.symptoms));
    lines.push('');
  }

  if (submission?.error_codes?.length) {
    lines.push('### Error codes');
    lines.push('');
    lines.push(asBulletBlock(submission.error_codes));
    lines.push('');
  }

  if (submission?.previous_repairs) {
    lines.push('### Previous repairs');
    lines.push('');
    lines.push(asNarrative(submission.previous_repairs));
    lines.push('');
  }

  if (submission?.troubleshooting_steps) {
    lines.push('### Troubleshooting already attempted');
    lines.push('');
    lines.push(asNarrative(submission.troubleshooting_steps));
    lines.push('');
  }

  for (const [title, records] of [['Official recalls', analysis?.recalls], ['Manufacturer service bulletins', analysis?.bulletins]]) {
    if (!records) continue;
    lines.push('\\Needspace{7\\baselineskip}', '', `## ${title}`, '');
    for (const note of records.notes) lines.push(plain(note), '');
    for (const { id, url, text } of records.list) lines.push(`- [${plain(id)}](${url}) ${plain(text)}`);
    lines.push('');
  }

  lines.push('\\clearpage', '');
  lines.push('## Comprehensive diagnostic analysis');
  lines.push('');
  lines.push(
    'The following fifteen sections are generated by DiagnosticPro from the intake data above. ' +
      'They are informational guidance for a second opinion — not a substitute for licensed professional diagnosis.',
  );
  lines.push('');

  for (const [heading, sections] of groups) for (const [key, title] of sections) {
    const content = analysis?.[key];
    if (key === 'shopInterrogation' || key === 'conversationScripting') lines.push('\\clearpage', '');
    if (heading && key === sections[0][0]) lines.push(`# ${heading}`, '');
    lines.push('\\Needspace{7\\baselineskip}', '');
    lines.push(`## ${title} {#${key}}`);
    if (key === 'shopInterrogation') {
      lines.push('', `**${plain(brief.machine)}** · ${date}`, '',
        'Ask the technician to record the test results and quote parts and labor separately.', '',
        '\\begingroup\\raggedright\\renewcommand{\\tightlist}{\\setlength{\\itemsep}{1em}}', '');
    }
    lines.push('');
    const bulletKeys = new Set([
      'differentialDiagnosis',
      'shopInterrogation',
      'costBreakdown',
      'ripoffDetection',
      'technicalEducation',
      'oemPartsStrategy',
      'negotiationTactics',
      'likelyCausesRanked',
      'recommendations',
      'sourceVerification',
      'nextStepsSummary',
    ]);
    lines.push(bulletKeys.has(key) ? asBulletBlock(content) : asNarrative(content));
    if (key === 'shopInterrogation') {
      lines.push('', '\\endgroup', '', '\\shopnotes', '');
    }
    lines.push('');
  }

  lines.push('---');
  lines.push('');
  lines.push('## Disclaimer');
  lines.push('');
  lines.push(
    'This report is generated by the DiagnosticPro AI platform, built by Intent Solutions. ' +
      'It is intended strictly for informational purposes and consumer protection guidance. ' +
      'It does not replace diagnosis or repair advice from a licensed professional. ' +
      'DiagnosticPro and Intent Solutions assume no liability for decisions made based on this report. ' +
      'Verify all findings with qualified technicians and follow manufacturer service procedures.',
  );
  lines.push('');
  lines.push(`© ${new Date().getFullYear()} intentsolutions.io LLC / DiagnosticPro. All rights reserved.`);
  lines.push('');

  return lines.join('\n');
}

const RENDER_TIMEOUT_MS = 120_000;

// Typesetting takes many seconds. Running it asynchronously keeps the server
// answering other customers meanwhile. Rejects with the tool's own message.
async function runTool(label, command, args, env) {
  try {
    await execFileAsync(command, args, {
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024,
      env,
      timeout: RENDER_TIMEOUT_MS,
      killSignal: 'SIGKILL',
    });
  } catch (error) {
    throw new Error(`${label} failed (${error.code ?? error.signal}): ${error.stderr || error.stdout || error.message}`);
  }
}

// The renderer handles untrusted text, so it never receives the server's
// environment (API keys). TeX may not run commands, or read or write files
// outside its own working and font directories.
function rendererEnv(tmpDir) {
  return {
    PATH: process.env.PATH,
    LANG: process.env.LANG || 'C.UTF-8',
    HOME: tmpDir,
    TMPDIR: tmpDir,
    shell_escape: 'f',
    openin_any: 'p',
    openout_any: 'p',
  };
}

/**
 * Render markdown to PDF using pandoc + whiteglove header.
 * @returns {Promise<{ engine: string, bytes: number }>}
 */
async function renderWhiteglovePdf(markdown, filePath) {
  const here = __dirname;
  const header = path.join(here, 'latex', 'diagnostic-report.tex');
  const preprocess = path.join(here, 'scripts', 'whiteglove-preprocess.py');
  if (!fs.existsSync(header)) throw new Error(`whiteglove header missing: ${header}`);
  if (!fs.existsSync(preprocess)) throw new Error(`whiteglove preprocess missing: ${preprocess}`);

  const engine = process.env.PDF_ENGINE === 'tectonic' ? 'tectonic' : 'xelatex';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpro-wg-'));
  const rawMd = path.join(tmpDir, 'report.md');
  const cleanMd = path.join(tmpDir, 'report.clean.md');

  try {
    fs.writeFileSync(rawMd, markdown, 'utf8');

    const env = rendererEnv(tmpDir);
    await runTool('whiteglove preprocess', 'python3', [preprocess, rawMd, cleanMd], env);

    fs.mkdirSync(path.dirname(filePath), { recursive: true });

    const args = [
      cleanMd,
      '--from=markdown-yaml_metadata_block-raw_html',
      '-o',
      filePath,
      `--pdf-engine=${engine}`,
      `--include-in-header=${header}`,
      `--resource-path=${path.join(here, 'latex')}`,
      '-V',
      'geometry:margin=0.8in',
      '-V',
      'documentclass=article',
      '-V',
      'fontsize=12pt',
      '-V', 'papersize=letter',
    ];

    await runTool('pandoc', 'pandoc', args, env);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).size < 1000) {
      throw new Error(`whiteglove PDF missing or too small: ${filePath}`);
    }
    return { engine: `pandoc+${engine}`, bytes: fs.statSync(filePath).size };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

/**
 * Build + render whiteglove PDF to filePath.
 */
function generateWhiteglovePDF(submission, analysis, filePath) {
  const md = buildReportMarkdown(submission, analysis);
  return renderWhiteglovePdf(md, filePath);
}

module.exports = {
  canRenderWhiteglove,
  buildReportMarkdown,
  renderWhiteglovePdf,
  generateWhiteglovePDF,
  SECTION_ORDER,
};
