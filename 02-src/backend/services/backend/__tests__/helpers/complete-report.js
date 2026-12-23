// A model reply with all 15 sections: the least the pipeline will deliver.
const { SECTIONS } = require('../../reportSections.js');

const completeReport = (diagnosis = 'Coil 1 is failing. Confidence 90%.') => SECTIONS
  .map(({ number, title }) => `${number}. ${title}\n${number === 1 ? diagnosis : `- Canned body for section ${number}.`}`)
  .join('\n\n');

module.exports = { completeReport };
