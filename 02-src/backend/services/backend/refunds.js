// Money back when a paid report cannot be delivered. The debt is recorded in the
// same transaction that marks the report failed, then paid through Stripe and
// retried until it lands, so neither a restart nor a Stripe outage can lose it.

const { queueEmail } = require('./emails.js');

const POLL_MS = 30_000;
const MAX_WAIT_MS = 60 * 60_000;
const iso = (ms) => new Date(ms).toISOString();

/** Owe the customer their payment. False when nothing was charged through Stripe. */
function oweRefund(db, submissionId, now = Date.now()) {
  const order = db.prepare('SELECT stripe_session_id, amount_paid_cents FROM diagnostic_submissions WHERE id = ?').get(submissionId);
  if (!order?.stripe_session_id || !(order.amount_paid_cents > 0)) return false;
  db.prepare(`
    INSERT INTO refunds (stripe_session_id, submission_id, amount_cents, state, attempts, run_after, created_at, updated_at)
    VALUES (@session, @id, @amount, 'due', 0, @now, @now, @now)
    ON CONFLICT(stripe_session_id) DO NOTHING
  `).run({ session: order.stripe_session_id, id: submissionId, amount: order.amount_paid_cents, now: iso(now) });
  return true;
}

// Full refunds only, so Stripe itself refuses a second one. The key covers the
// remaining gap: a crash after Stripe accepted but before the result was saved.
// It changes after a refused attempt because Stripe replays stored errors.
async function sendRefund(stripe, row) {
  const session = await stripe.checkout.sessions.retrieve(row.stripe_session_id);
  if (!session.payment_intent) throw new Error('The checkout session has no payment to refund');
  const paymentIntent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent.id;
  try {
    const refund = await stripe.refunds.create(
      { payment_intent: paymentIntent, metadata: { submissionId: row.submission_id, reason: 'report_not_delivered' } },
      { idempotencyKey: `refund-${row.stripe_session_id}-${row.attempts}` },
    );
    if (['failed', 'canceled'].includes(refund.status)) throw new Error(`Stripe reported the refund as ${refund.status}`);
    return refund.id;
  } catch (error) {
    if (error.code === 'charge_already_refunded') return null; // refunded by hand, or by an attempt we did not see finish
    throw error;
  }
}

function createRefunder({ db, getStripe, onRefunded = () => {}, log = () => {}, pollMs = POLL_MS }) {
  let running = null;
  let timer = null;

  async function drain(now) {
    const due = db.prepare("SELECT * FROM refunds WHERE state = 'due' AND run_after <= ? ORDER BY created_at").all(iso(now));
    for (const row of due) {
      try {
        const refundId = await sendRefund(getStripe(), row);
        const done = iso(Date.now());
        db.transaction(() => {
          db.prepare("UPDATE refunds SET state = 'done', refund_id = ?, last_error = NULL, updated_at = ? WHERE stripe_session_id = ?")
            .run(refundId, done, row.stripe_session_id);
          db.prepare("UPDATE diagnostic_submissions SET status = 'refunded', updated_at = ? WHERE id = ? AND status = 'refunding'")
            .run(done, row.submission_id);
          queueEmail(db, row.submission_id, 'refunded');
        })();
        onRefunded();
        log({ phase: 'refund', status: 'ok', submissionId: row.submission_id, refundId });
      } catch (error) {
        const wait = Math.min(pollMs * 2 ** row.attempts, MAX_WAIT_MS);
        db.prepare('UPDATE refunds SET attempts = attempts + 1, run_after = ?, last_error = ?, updated_at = ? WHERE stripe_session_id = ?')
          .run(iso(now + wait), String(error.message).slice(0, 1000), iso(now), row.stripe_session_id);
        log({ phase: 'refund', status: 'error', submissionId: row.submission_id, error: { code: 'REFUND_FAILED', message: error.message } });
      }
    }
  }

  /** Pay everything due. One pass at a time; callers during a pass share it. */
  function run(now = Date.now()) {
    running ||= drain(now).finally(() => { running = null; });
    return running;
  }
  const tick = () => {
    if (db.open) run().catch((error) => log({ phase: 'refund', status: 'error', error: { message: error.message } }));
  };

  return {
    run,
    // After the current transaction commits. Only once started, so importing the
    // app never contacts Stripe.
    wake() { if (timer) setImmediate(tick); },
    start() { timer = setInterval(tick, pollMs); timer.unref(); tick(); },
    stop() { clearInterval(timer); timer = null; },
  };
}

module.exports = { oweRefund, createRefunder };
