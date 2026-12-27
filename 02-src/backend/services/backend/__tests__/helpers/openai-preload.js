// Preload for child-process tests: replaces `openai` with a file-driven fake.
// Each report call appends to FAKE_LLM_LOG. While FAKE_LLM_HOLD exists the call hangs,
// so a test can kill the server in the middle of a report. FAKE_LLM_EMPTY makes
// every reply blank.
const fs = require('fs');
const Module = require('module');

class FakeOpenAI {
  constructor() {
    this.chat = { completions: { create: async (body) => {
      const { completeReport, completePlan } = require('./complete-report.js');
      if (body.messages[0].content === 'Reply with ok.') return { choices: [] }; // aiCheck.js
      if (body.response_format?.type === 'json_schema') return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(completePlan()) } }] };
      fs.appendFileSync(process.env.FAKE_LLM_LOG, 'call\n');
      while (fs.existsSync(process.env.FAKE_LLM_HOLD)) await new Promise((r) => setTimeout(r, 50));
      return { choices: [{ finish_reason: 'stop', message: { content: process.env.FAKE_LLM_EMPTY ? '' : completeReport() } }] };
    } } };
  }
}

const load = Module._load;
Module._load = function patched(id, ...rest) {
  return id === 'openai' ? FakeOpenAI : load.call(this, id, ...rest);
};
