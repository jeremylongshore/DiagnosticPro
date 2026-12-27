/**
 * The free first look: official recalls and code meanings, before payment.
 * No AI and nothing stored. Safety warnings and the test to ask for are worked
 * out in the browser (firstLook.ts), so no limit here can hold them back.
 */
// Titles come from OBDex (CC0, github.com/foerbsnavi/OBDex). Kept only where the
// separately compiled python-OBD list says the same, plus 20 checked by hand.
const TITLES = require('./codeTitles.json');

// What an SPN number names, in our words. Kept only where documents from at least
// two makers agree; "makers" lists whose. A number not here is unknown.
const SPN_NAMES = require('./spnNames.json');

const MAX_CODES = 8;
const SPN = /\bSPN\s*[:#]?\s*(\d{1,6})(?!\d)(?:[\s,/:-]*FMI\s*[:#]?\s*(\d{1,2})\b)?/g;

// How the part failed, from the SAE J1939 failure mode number, in our words.
const FMI = [
  'reading above normal, most severe level', 'reading below normal, most severe level', 'reading erratic or not believable',
  'voltage too high', 'voltage too low', 'current too low or open circuit', 'current too high or short to ground',
  'mechanical part not responding as commanded', 'abnormal frequency or pulse', 'updates arriving at the wrong rate',
  'reading changing at an abnormal rate', 'cause not identified', 'failed device or component', 'out of calibration',
  'special instructions, see the maker’s manual', 'reading above normal, least severe level', 'reading above normal, moderately severe level',
  'reading below normal, least severe level', 'reading below normal, moderately severe level', 'network data in error',
];

/** Each code's published title, or a plain statement that we could not check it. */
function codeMeanings(errorCodes = '', problem = '') {
  const found = new Map();
  const codes = String(errorCodes).toUpperCase();
  const text = `${codes}\n${String(problem).toUpperCase()}`;
  // "C1500" in a sentence is a truck, so chassis and body codes count only in the codes box.
  for (const [code] of [...codes.matchAll(/\b[PBCU][0-3][0-9A-F]{3}\b/g), ...text.matchAll(/\b[PU][0-3][0-9A-F]{3}\b/g)]) {
    const makerOnly = /^(?:[BCU][12]|P1|P3[0-3])/.test(code);
    found.set(code, TITLES[code]
      ? { code, meaning: TITLES[code], verified: true }
      : { code, meaning: makerOnly ? 'The vehicle maker defines this code. Ask the shop for the maker’s exact wording.' : 'Not verified. Ask the shop for the exact wording in its service information.', verified: false });
  }
  for (const [, spn, fmi] of text.matchAll(SPN)) {
    const code = fmi ? `SPN ${spn} FMI ${fmi}` : `SPN ${spn}`;
    const part = SPN_NAMES[spn]?.name;
    const how = FMI[Number(fmi)];
    found.set(code, {
      code,
      meaning: [part && `${part}.`, how && `How it failed: ${how}.`, !part && !how && 'Not verified.',
        !part && 'The SPN number names the part or reading. Ask the shop which one it is.'].filter(Boolean).join(' '),
      verified: Boolean(part || how),
    });
  }
  return [...found.values()].slice(0, MAX_CODES);
}

/** The SPN numbers in a text that we have a checked name for. */
function checkedSpns(text) {
  const spns = [...String(text).toUpperCase().matchAll(SPN)].map(([, spn]) => spn);
  return [...new Set(spns)].filter((spn) => SPN_NAMES[spn]).slice(0, MAX_CODES);
}

const named = (spn) => `SPN ${spn}: ${SPN_NAMES[spn].name}`;

/** For the report's instructions, or '' when no reported code has a checked name. */
function spnRule(text) {
  const spns = checkedSpns(text);
  if (!spns.length) return '';
  return ` Checked names for the reported codes, from the documents of at least two makers: ${spns.map(named).join('; ')}. Use these names as what the codes mean. If the customer, the shop or a document gives one of these codes a different name, say so in PRIMARY DIAGNOSIS, name both parts, and make confirming the exact code and part the first check before any part is bought. Do not say the shop is dishonest; a label can be a simple mix-up. If nobody gave a different name, write the report exactly as if this note were not here: do not discuss the code's name, compare names or mention checking. A code names a circuit or reading; it does not prove that part failed.`;
}

/** For the report's sources section. */
function spnSummary(text) {
  const spns = checkedSpns(text);
  return spns.length ? `Code names checked against documents from at least two makers: ${spns.map(named).join('; ')}.` : '';
}

/** Only short strings go any further. */
function cleanInput(body) {
  const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
  return {
    equipmentType: text(body?.equipmentType, 40), make: text(body?.make, 80), model: text(body?.model, 80), year: text(body?.year, 4),
    serialNumber: text(body?.serialNumber, 40), errorCodes: text(body?.errorCodes, 500), problem: text(body?.problem, 4000),
  };
}

module.exports = { spnRule, spnSummary, codeMeanings, cleanInput };
