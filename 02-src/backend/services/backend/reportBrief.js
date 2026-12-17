// Both renderers use the same short excerpts. Keep the full source sections intact.
function excerpt(content, limit) {
  const value = Array.isArray(content) ? content.find(item => String(item).trim()) : content;
  const text = String(value || '').replace(/[*#`]/g, '').replace(/^\s*(?:[•-]|\d+\.)\s+/, '').trim();
  const first = text.split(/\n|(?<=[.!?])\s+/)[0];
  if (first.length <= limit) return first;
  return first.slice(0, limit).replace(/\s+\S*$/, '') + '…';
}

function reportBrief(submission, analysis) {
  const diagnosis = String(analysis?.primaryDiagnosis || '').replace(/[*_]/g, '');
  const score = /\bconfidence(?:\s+(?:level|score|of|is))?\s*[:=]?\s*(100|\d{1,2}(?:\.\d+)?)\s*%/i.exec(diagnosis)
    || /\b(100|\d{1,2}(?:\.\d+)?)\s*%\s*confidence\b/i.exec(diagnosis);
  const machine = [submission?.year, submission?.make, submission?.model].filter(Boolean).join(' ');
  return {
    machine: (machine || submission?.equipment_type || 'Equipment report').slice(0, 70),
    ref: String(submission?.id || '').replace(/[^a-z0-9]/gi, '').slice(-10) || 'unknown',
    cause: excerpt(analysis?.primaryDiagnosis, 170) || 'No primary diagnosis provided.',
    confidence: score ? 'AI confidence ' + score[1] + '%' : 'Confidence not stated',
    next: excerpt(analysis?.nextStepsSummary, 145) || 'Review the findings with a qualified technician.',
  };
}

module.exports = { reportBrief };
