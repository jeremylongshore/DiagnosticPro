// The 15 report sections: reading them out of the model's reply, and deciding
// whether the reply is complete enough to deliver.

const SECTIONS = [
  ['primaryDiagnosis', 'PRIMARY DIAGNOSIS', 'string'],
  ['differentialDiagnosis', 'DIFFERENTIAL DIAGNOSIS', 'list'],
  ['diagnosticVerification', 'DIAGNOSTIC VERIFICATION', 'string'],
  ['shopInterrogation', 'QUESTIONS FOR YOUR SHOP', 'list'],
  ['conversationScripting', 'CONVERSATION SCRIPTING', 'string'],
  ['costBreakdown', 'COST BREAKDOWN', 'list'],
  ['ripoffDetection', 'REVIEWING THE QUOTE', 'list'],
  ['authorizationGuide', 'AUTHORIZATION GUIDE', 'string'],
  ['technicalEducation', 'TECHNICAL EDUCATION', 'list'],
  ['oemPartsStrategy', 'OEM PARTS STRATEGY', 'list'],
  ['negotiationTactics', 'NEGOTIATION TACTICS', 'list'],
  ['likelyCausesRanked', 'LIKELY CAUSES (RANKED)', 'list'],
  ['recommendations', 'RECOMMENDATIONS', 'list'],
  ['sourceVerification', 'SOURCE VERIFICATION', 'list'],
  ['nextStepsSummary', 'NEXT STEPS SUMMARY', 'list'],
].map(([key, title, mode], i) => ({ number: i + 1, key, title, mode }));

/**
 * Is this line the heading of a section after `last`? Sections contain numbered
 * lists too, so a number alone is not enough: the title must match, or the line
 * must be the next number and look like a heading (capitals, or markdown marks
 * around a recognisable title).
 */
function headingOf(line, last) {
  const m = /^\s{0,3}(#{1,6}\s*)?(\**)\s*(\d{1,2})[.)]\s*(.+)$/.exec(line);
  if (!m) return null;
  const section = SECTIONS[Number(m[3]) - 1];
  if (!section || section.number <= last) return null;
  const text = m[4].replace(/\*/g, '').trim();
  const upper = text.toUpperCase();
  if (upper.startsWith(section.title)) {
    return { section, inline: text.slice(section.title.length).replace(/^[\s:–—-]+/, '') };
  }
  if (section.number !== last + 1) return null;
  const marked = Boolean(m[1] || m[2]);
  const sharesWord = section.title.split(/[^A-Z]+/).some((w) => w.length > 3 && upper.includes(w));
  const capitals = /[A-Z]{3}/.test(text) && !/[a-z]/.test(text);
  if (capitals || (marked && sharesWord) || (upper.length > 7 && section.title.startsWith(upper.replace(/:$/, '')))) {
    return { section, inline: '' };
  }
  return null;
}

function toList(content) {
  return content.split('\n')
    .map((line) => line.trim().replace(/^[-*•]+\s*/, '').replace(/^\d+\.\s*/, '').trim())
    .filter(Boolean);
}

function parseFullAnalysis(fullAnalysis = '') {
  if (typeof fullAnalysis !== 'string') return {};
  const found = [];
  let last = 0;
  for (const line of fullAnalysis.replace(/\r\n/g, '\n').split('\n')) {
    const heading = headingOf(line, last);
    if (heading) {
      last = heading.section.number;
      found.push({ section: heading.section, lines: heading.inline ? [heading.inline] : [] });
    } else if (found.length) {
      found[found.length - 1].lines.push(line);
    }
  }
  const sections = {};
  for (const { section, lines } of found) {
    const content = lines.join('\n').trim();
    if (!content) continue;
    if (section.mode === 'string') {
      sections[section.key] = content;
    } else {
      const items = toList(content);
      sections[section.key] = items.length ? items : [content];
    }
  }
  return sections;
}

/** Titles of the sections a reply lacks. A deliverable report returns []. */
function missingSections(fullAnalysis) {
  const parsed = parseFullAnalysis(fullAnalysis);
  return SECTIONS.filter(({ key }) => !parsed[key]).map(({ title }) => title);
}

const UNCHECKED_SOURCES = '- We have not opened or checked these sources. Ask the shop for the exact document it is relying on.';

/**
 * The model writes links from memory, and many lead nowhere. Keep the name of
 * the site, drop the page address, and say the sources are unchecked.
 */
function withoutUncheckedLinks(text, checked = []) {
  const lines = checked.filter(Boolean);
  const site = (url) => url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0];
  const plain = text
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/gi, (_, label, url) => (/^https?:/i.test(label) ? site(url) : `${label} (${site(url)})`))
    .replace(/(?:https?:\/\/|\bwww\.)[^\s<>()[\]"'*]+/gi, (url) => site(url) + (/[/?#]/.test(url.replace(/^https?:\/\//i, '')) ? /[.,;:!]*$/.exec(url)[0] : ''));
  let last = 0;
  return plain.split('\n').flatMap((line) => {
    const heading = headingOf(line, last);
    if (!heading) return [line];
    last = heading.section.number;
    return heading.section.key === 'sourceVerification'
      ? [line, ...lines.map((l) => `- ${l}`), lines.length ? UNCHECKED_SOURCES.replace('these sources', 'the sources below') : UNCHECKED_SOURCES] : [line];
  }).join('\n');
}

module.exports = { withoutUncheckedLinks, headingOf, SECTIONS, parseFullAnalysis, missingSections };
