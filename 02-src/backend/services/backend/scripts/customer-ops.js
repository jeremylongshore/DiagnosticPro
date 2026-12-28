// Run inside the backend container. Avoid exposing report URLs, tokens or contact lists.
const Database = require('better-sqlite3');
const { aiCosts } = require('../aiUsage.js');

function snapshot(db, days, email = '') {
  const cohort = `WITH orders AS (
    SELECT *, lower(trim(json_extract(payload, '$.email'))) AS contact,
      coalesce(stripe_session_id GLOB 'cs_live_*' AND paid_at IS NOT NULL
        AND amount_paid_cents > 0, 0) AS live
    FROM diagnostic_submissions WHERE julianday(created_at) >= julianday('now') - ?
  )`;
  const totals = db.prepare(cohort + `
    SELECT count(*) submissions, count(*) FILTER (WHERE status='pending') pending,
      count(*) FILTER (WHERE length(json_extract(payload,'$.soundSummary')) > 0) with_sound,
      count(*) FILTER (WHERE live) live_positive_orders,
      count(*) FILTER (WHERE live AND status='ready') live_ready,
      count(*) FILTER (WHERE live AND status IN ('failed','refunding','refunded')) live_failed,
      count(*) FILTER (WHERE paid_at IS NOT NULL AND NOT live) other_payment_records,
      (SELECT count(*) FROM (SELECT contact FROM orders WHERE live AND contact <> ''
        GROUP BY contact HAVING count(*) > 1)) repeat_live_emails
    FROM orders`).get(days);
  const cases = db.prepare(cohort + `
    SELECT id, created_at, status, paid_at, live, retry_count
    FROM orders WHERE CASE WHEN ? <> '' THEN contact = ?
      ELSE paid_at IS NOT NULL AND status <> 'ready' END
    ORDER BY created_at DESC LIMIT 100`).all(days, email, email);
  return { days, totals, cases };
}

// Real customers from finished form to download. Umami holds the steps before
// this: visitors, then the "form-start" event.
function funnel(db, days) {
  return db.prepare(`WITH orders AS (
    SELECT *, coalesce(stripe_session_id GLOB 'cs_live_*' AND amount_paid_cents > 0, 0) AS bought,
      lower(trim(coalesce(json_extract(payload, '$.email'), ''))) AS email
    FROM diagnostic_submissions WHERE julianday(created_at) >= julianday('now') - ?
  ), marked AS (
    SELECT *, email = '' OR email LIKE '%@intentsolutions.io' OR email LIKE '%@example.%' AS ours FROM orders
  )
  SELECT count(*) FILTER (WHERE ours) our_own_tests,
    count(*) FILTER (WHERE NOT ours) form_finished,
    count(*) FILTER (WHERE NOT ours AND bought) paid,
    count(*) FILTER (WHERE NOT ours AND bought AND status = 'ready') report_ready,
    count(*) FILTER (WHERE NOT ours AND bought AND delivered_at IS NOT NULL) downloaded,
    count(*) FILTER (WHERE NOT ours AND bought AND status IN ('refunding', 'refunded')) refunded
  FROM marked`).get(days);
}

if (require.main === module) {
  const days = Number(process.argv[2] || 30);
  if (!Number.isInteger(days) || days < 1 || !process.env.DB_PATH) throw Error('Set DB_PATH and supply positive whole days');
  const db = new Database(process.env.DB_PATH, { readonly: true, fileMustExist: true });
  console.log(JSON.stringify({ funnel: funnel(db, days), ai_cost: aiCosts(db, days), ...snapshot(db, days, (process.env.SUPPORT_EMAIL || '').trim().toLowerCase()) }, null, 2));
  db.close();
}
module.exports = { snapshot, funnel };
