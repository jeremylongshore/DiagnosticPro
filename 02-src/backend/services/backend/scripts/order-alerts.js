// Orders that need the owner, as JSON. Run inside the backend container by the
// host's alert timer, which sends each key once. Read-only, and free of customer
// details: the alert channel gets order IDs and nothing else.
const Database = require('better-sqlite3');

const STALLED_MINUTES = 15;
const REFUND_TRIES = 3;
const EMAIL_TRIES = 3;

const REASONS = {
  no_submission_id: 'A payment arrived without an order ID',
  unknown_submission: 'A payment arrived for an order we do not have',
  paid_twice: 'An order was paid for twice',
};

function problems(db, now = Date.now()) {
  const found = [];
  const add = (kind, ref, text) => found.push({ key: `${kind}:${ref}`, text });

  for (const j of db.prepare(`
    SELECT j.submission_id AS id, j.updated_at AS at, s.status FROM report_jobs j
    LEFT JOIN diagnostic_submissions s ON s.id = j.submission_id WHERE j.state = 'failed'`).all()) {
    const money = { refunded: 'Refunded.', refunding: 'Refund on its way.' }[j.status] || 'Nothing was charged, so there is no refund.';
    add('report_failed', `${j.id}:${j.at}`, `Report ${j.id} failed after every try. ${money}`);
  }
  for (const r of db.prepare("SELECT stripe_session_id AS session, submission_id AS id, attempts FROM refunds WHERE state = 'due' AND attempts >= ?").all(REFUND_TRIES)) {
    add('refund_stuck', r.session, `Refund for ${r.id} has failed ${r.attempts} times and is still owed. Refund it in Stripe.`);
  }
  for (const e of db.prepare("SELECT submission_id AS id, kind, attempts FROM emails WHERE state = 'due' AND attempts >= ?").all(EMAIL_TRIES)) {
    add('email_stuck', `${e.id}:${e.kind}`, `The "${e.kind}" email for ${e.id} has failed ${e.attempts} times. Check the mail settings.`);
  }
  for (const s of db.prepare(`
    SELECT id, paid_at FROM diagnostic_submissions
    WHERE status IN ('paid', 'processing', 'requeued') AND julianday(coalesce(paid_at, updated_at)) < julianday(?)`)
    .all(new Date(now - STALLED_MINUTES * 60_000).toISOString())) {
    add('report_stalled', `${s.id}:${s.paid_at}`, `Report ${s.id} is still not finished ${STALLED_MINUTES} minutes after payment.`);
  }
  for (const p of db.prepare('SELECT stripe_session_id AS session, submission_id AS id, reason FROM payment_problems').all()) {
    add('payment_problem', p.session, `${REASONS[p.reason] || p.reason}${p.id ? ` (${p.id})` : ''}. Look it up in Stripe and refund it if it is real.`);
  }
  // Before payment_problems existed, an unmatched payment left only this row.
  for (const a of db.prepare(`
    SELECT id FROM analyses WHERE id NOT IN (SELECT id FROM diagnostic_submissions)
      AND id NOT IN (SELECT submission_id FROM payment_problems WHERE submission_id IS NOT NULL)`).all()) {
    add('payment_problem', a.id, `${REASONS.unknown_submission} (${a.id}). Look it up in Stripe and refund it if it is real.`);
  }
  return found;
}

if (require.main === module) {
  if (!process.env.DB_PATH) throw Error('Set DB_PATH');
  const db = new Database(process.env.DB_PATH, { readonly: true, fileMustExist: true });
  console.log(JSON.stringify(problems(db)));
  db.close();
}
module.exports = { problems };
