// Page one of the report. Both renderers use these fields, so the cause, its
// confidence, the safety note and the first step can never stand in for each
// other. The full sections stay intact later in the report.

const { headingOf, parseFullAnalysis } = require('./reportSections');

const clean = (text) => String(text || '').replace(/[*#`]/g, '').replace(/^\s*(?:[•-]|\d+\.)\s+/, '').trim();
const asItems = (content) => (Array.isArray(content) ? content : String(content || '').split('\n'))
  .map(clean).filter(Boolean);

/** Whole sentences up to the limit; a single longer sentence ends in an ellipsis. */
function excerpt(text, limit) {
  let out = '';
  for (const sentence of clean(text).split(/(?<=[.!?])\s+/)) {
    if (out && out.length + sentence.length + 1 > limit) break;
    out = out ? `${out} ${sentence}` : sentence;
  }
  return out.length <= limit ? out : `${out.slice(0, limit).replace(/[\s,;:]+\S*$/, '')}…`;
}

const SAFETY = /^(?:safety|urgency|urgent|warning|danger|do not (?:drive|operate|run|use)|stop (?:driving|operating|using))\b/i;
const USE = /^use until repaired\b/i; // the all-clear version of the safety note
const CAUSE = /^(?:(?:most likely |primary |likely )?(?:root )?cause|primary (?:fault|diagnosis))\b/i;
const PERCENT = /(100|\d{1,2}(?:\.\d+)?)\s*%/;

// "Root cause most likely: text" -> "text". Labels are short, so a colon deep in
// a sentence is left alone.
const dropLabel = (text) => text.replace(/^[^:.]{1,60}:\s+/, '');
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** The top ranked cause with the percentage stated for that cause. */
function rankedCause(analysis) {
  const first = asItems(analysis?.likelyCausesRanked)[0] || '';
  // "Primary cause (90%): text" puts the score inside the label.
  const labelled = /^(?:primary|most likely|top)(?: cause)?\s*\((\d{1,3})%[^)]*\)\s*[:—–-]\s*(.+)$/i.exec(first);
  if (labelled) return { text: labelled[2], score: labelled[1] };
  const text = first.replace(/^(?:primary|most likely|top)(?: cause)?\s*[:—–-]\s*/i, '');
  const score = PERCENT.exec(text);
  if (!score) return null;
  const before = text.slice(0, score.index).replace(/[\s,:(—–-]+(?:confidence)?[\s,:(—–-]*$/i, '');
  return before.length > 3 ? { text: before, score: score[1] } : null;
}

function statedConfidence(diagnosis) {
  const text = diagnosis.replace(/[*_]/g, '');
  const score = /\bconfidence(?:\s+(?:level|score|of|is))?\s*[:=]?\s*(100|\d{1,2}(?:\.\d+)?)\s*%/i.exec(text)
    || /\b(100|\d{1,2}(?:\.\d+)?)\s*%\s*confidence\b/i.exec(text);
  return score && score[1];
}

// "Confidence: 74%" or "74% confidence".
const STATED = /(\bconfidence[*_]*(?:\s+(?:level|score|of|is))?\s*[:=]?[\s*_]*)(?:100|\d{1,2}(?:\.\d+)?)(?=\s*%)|\b(?:100|\d{1,2}(?:\.\d+)?)(?=\s*%[\s*_]*confiden)/gi;

/**
 * The AI scores the diagnosis twice, once in section 1 and once in the ranked
 * list, and the two often differ. The ranked list is what page one shows, so
 * section 1 repeats its top figure. Without a ranked figure nothing changes.
 */
function withOneConfidence(text) {
  const score = rankedCause(parseFullAnalysis(text))?.score;
  if (!score) return text;
  let last = 0;
  return text.split('\n').map((line) => {
    const heading = headingOf(line, last);
    if (heading) last = heading.section.number;
    return last === 1 ? line.replace(STATED, (_, label = '') => `${label}${score}`) : line;
  }).join('\n');
}

function reportBrief(submission, analysis) {
  const diagnosis = asItems(analysis?.primaryDiagnosis);
  const safety = diagnosis.find((item) => SAFETY.test(item));
  const ranked = rankedCause(analysis);
  const written = diagnosis.find((item) => CAUSE.test(item)) || diagnosis.find((item) => !SAFETY.test(item) && !USE.test(item));
  const cause = ranked ? ranked.text : dropLabel(written || '');
  const score = ranked ? ranked.score : statedConfidence(String(analysis?.primaryDiagnosis || ''));
  const machine = [submission?.year, submission?.make, submission?.model].filter(Boolean).join(' ');
  return {
    machine: (machine || submission?.equipment_type || 'Equipment report').slice(0, 70),
    ref: String(submission?.id || '').replace(/[^a-z0-9]/gi, '').slice(-10) || 'unknown',
    cause: capital(excerpt(cause, 220)) || 'No primary diagnosis provided.',
    confidence: score ? `AI confidence ${score}%` : 'Confidence not stated',
    safety: safety ? capital(excerpt(dropLabel(safety), 400)) : '',
    next: excerpt(asItems(analysis?.nextStepsSummary)[0], 240) || 'Review the findings with a qualified technician.',
  };
}

module.exports = { reportBrief, withOneConfidence };
