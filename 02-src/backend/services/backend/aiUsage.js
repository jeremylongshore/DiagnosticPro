// What the AI costs on each order. Every call made for an order goes through
// aiClient, which keeps the token counts the provider sends back: numbers only,
// never the prompt or the reply. Prices are applied when the counts are read, so
// a corrected price also corrects old orders.
const OpenAI = require('openai');

// Dollars per million tokens, standard tier, read 2026-12-28 from
// https://developers.openai.com/api/docs/pricing. gpt-6.2-sol costs more above
// 272,000 input tokens; our prompts are a small fraction of that.
const PRICES = {
  'gpt-6.2-sol': { input: 2, cached: 0.1, cacheWrite: 2.5, output: 10 },
  'gpt-5.4': { input: 2.5, cached: 0.25, cacheWrite: 2.5, output: 15 },
  'gpt-4o': { input: 2.5, cached: 1.25, cacheWrite: 2.5, output: 10 }
};

/** An OpenAI client for one step of one order. Keeping the counts never fails the call. */
function aiClient(options, { db, submissionId, step }) {
  const openai = new OpenAI(options);
  const create = async (body, requestOptions) => {
    const reply = await openai.chat.completions.create(body, requestOptions);
    try {
      if (submissionId && reply?.usage) {
        db.prepare('INSERT INTO ai_usage (submission_id, step, model, usage, created_at) VALUES (?, ?, ?, ?, ?)')
          .run(submissionId, step, body.model, JSON.stringify(reply.usage), new Date().toISOString());
      }
    } catch (err) {
      console.error(`AI usage not recorded for ${submissionId} (${step}): ${err?.message || err}`);
    }
    return reply;
  };
  return { chat: { completions: { create } } };
}

/** Dollars for one call, or null when we have no price or no counts. Cached and
 *  cache-write tokens are part of prompt_tokens, each billed at its own rate. */
function costOf(model, usage) {
  const price = PRICES[model];
  const { prompt_tokens: prompt, completion_tokens: output, prompt_tokens_details: details } = usage || {};
  if (!price || !Number.isFinite(prompt) || !Number.isFinite(output)) return null;
  const cached = details?.cached_tokens || 0;
  const written = details?.cache_write_tokens || 0;
  const plain = Math.max(0, prompt - cached - written);
  return (plain * price.input + cached * price.cached + written * price.cacheWrite + output * price.output) / 1e6;
}

/** What the AI cost on orders placed in the last `days` days. */
function aiCosts(db, days) {
  const rows = db.prepare(`SELECT u.submission_id AS id, u.step, u.model, u.usage FROM ai_usage u
    JOIN diagnostic_submissions s ON s.id = u.submission_id
    WHERE julianday(s.created_at) >= julianday('now') - ?`).all(days);
  const orders = {};
  const steps = {};
  let unpriced = 0;
  for (const row of rows) {
    const cost = costOf(row.model, JSON.parse(row.usage));
    const order = orders[row.id] ??= { cost: 0, report: false, whole: true };
    order.report ||= row.step === 'report';
    if (cost === null) {
      unpriced += 1;
      order.whole = false;
      continue;
    }
    order.cost += cost;
    steps[row.step] = (steps[row.step] || 0) + cost;
  }
  const round = (n) => Math.round(n * 1e4) / 1e4;
  const all = Object.values(orders);
  // An order with a call we cannot price would make the average look too low.
  const reports = all.filter((o) => o.report && o.whole).map((o) => o.cost);
  return {
    orders_with_a_report: reports.length,
    average_per_report_usd: reports.length ? round(reports.reduce((a, b) => a + b, 0) / reports.length) : null,
    highest_report_usd: reports.length ? round(Math.max(...reports)) : null,
    spent_without_a_report_usd: round(all.filter((o) => !o.report).reduce((a, o) => a + o.cost, 0)),
    by_step_usd: Object.fromEntries(Object.entries(steps).map(([step, cost]) => [step, round(cost)])),
    calls_without_a_price: unpriced
  };
}

module.exports = { aiClient, costOf, aiCosts };
