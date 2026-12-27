// Can the AI write a report right now? Asked before an order is saved, because
// the pay button appears only for a saved order. A provider that says our
// account is out of credit or locked out stays that way until someone acts, so
// taking money then only leads to a refund. Any other trouble may pass in
// minutes and the report worker retries, so it does not stop an order.
const OpenAI = require('openai');

const OK_FOR_MS = 5 * 60_000;
const BLOCKED_FOR_MS = 60_000;

const accountProblem = (error) => error?.status === 401
  || [error?.code, error?.type, error?.error?.code].some((c) => ['insufficient_quota', 'credit_balance_exhausted', 'invalid_api_key', 'account_deactivated'].includes(c));

/** The smallest real call. Listing models would answer even with no credit left. */
const smallestCall = ({ apiKey, baseURL, model }) => new OpenAI({ apiKey, baseURL, timeout: 6_000, maxRetries: 0 })
  .chat.completions.create({ model, messages: [{ role: 'user', content: 'Reply with ok.' }] });

/** `probe` makes that call. Returns a function that resolves to null, or to the reason. */
function createAiCheck({ probe, onChange = () => {}, now = Date.now }) {
  let last = { reason: null, until: -1 };
  let running = null;
  return function aiProblem() {
    if (now() < last.until) return Promise.resolve(last.reason);
    running ??= Promise.resolve().then(probe).then(() => ({ reason: null, for: OK_FOR_MS }), (error) => (accountProblem(error)
      ? { reason: String(error.code || error.status), for: BLOCKED_FOR_MS }
      : { reason: last.reason, for: 0 })) // no clear answer: keep what we knew and ask again next time
      .then((found) => {
        if (found.reason !== last.reason) onChange(found.reason);
        last = { reason: found.reason, until: now() + found.for };
        return found.reason;
      }).finally(() => { running = null; });
    return running;
  };
}

module.exports = { createAiCheck, smallestCall };
