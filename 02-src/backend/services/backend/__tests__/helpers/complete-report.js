// A model reply with all 15 sections: the least the pipeline will deliver.
const { SECTIONS } = require('../../reportSections.js');

const completeReport = (diagnosis = 'Coil 1 is failing. Confidence 90%.') => SECTIONS
  .map(({ number, title }) => `${number}. ${title}\n${number === 1 ? diagnosis : `- Canned body for section ${number}.`}`)
  .join('\n\n');

// The smallest plan reply that passes its checks.
const completePlan = () => ({
  decision: 'no_quote', headline: 'Test the coil first.', why: 'Nothing has been tested yet.', safety: '',
  causes: [{ name: 'Coil 1', confidence: 90, why: 'Misfire on one cylinder.' }],
  tests: [{ name: 'Swap the coil', why: 'Free.', how: 'See if the misfire moves.', pass: { label: 'Stayed', means: 'Not the coil.' }, fail: { label: 'Moved', means: 'Replace the coil.' } }],
  quote: [], message: 'Please swap the coil and tell me if the misfire moves.',
});

module.exports = { completeReport, completePlan };
