// Aggregate-only reconciliation. Run inside the production backend, using read-only Stripe requests.
const Database = require('better-sqlite3');
const Stripe = require('stripe');

async function reconcile(days) {
  if (!Number.isInteger(days) || days < 1 || !process.env.DB_PATH) throw Error('Invalid reporting window or DB_PATH');
  if (!/^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY || '')) throw Error('Live Stripe access required');
  const db = new Database(process.env.DB_PATH, { readonly: true, fileMustExist: true });
  const stripe = Stripe(process.env.STRIPE_SECRET_KEY);
  const since = Math.floor(Date.now() / 1000) - days * 86400;
  const totals = { paid: 0, unmatched: 0, refunded: 0, discounted: 0, duplicates: 0, staff: 0, ready: 0, delivered: {} };
  const seen = new Set();
  // Staff live receipts can use personal addresses. Supply those submission IDs from private operations records.
  const excluded = new Set((process.env.EXCLUDE_SUBMISSIONS || '').split(','));
  try {
    const columns = db.pragma('table_info(diagnostic_submissions)').map(col => col.name);
    const source = columns.includes('acquisition_source') ? 'acquisition_source' : 'NULL';
    const delivery = columns.includes('delivered_at') ? 'delivered_at' : 'NULL';
    const lookup = db.prepare(`SELECT status, stripe_session_id, ${source} AS source, ${delivery} AS delivered,
      lower(json_extract(payload, '$.email')) LIKE '%@intentsolutions.io' AS staff
      FROM diagnostic_submissions WHERE id=?`);
    for await (const s of stripe.checkout.sessions.list({ created: { gte: since }, limit: 100 })) {
      if (!s.livemode) throw Error('Live Stripe access required');
      const id = s.metadata?.submissionId || s.client_reference_id || '';
      if (!/^diag_\d{13}_[0-9a-f]{8}$/.test(id) || s.payment_status !== 'paid') continue;
      totals.paid++;
      if (s.currency !== 'usd' || s.amount_total !== 499 || s.total_details?.amount_discount) { totals.discounted++; continue; }
      const payment = await stripe.paymentIntents.retrieve(s.payment_intent, { expand: ['latest_charge'] });
      if (!payment.latest_charge?.paid) throw Error('Incomplete Stripe charge data');
      if (payment.latest_charge.amount_refunded || payment.latest_charge.disputed) { totals.refunded++; continue; }
      const row = lookup.get(id);
      if (!row) { totals.unmatched++; continue; }
      if (row.staff || excluded.has(id)) { totals.staff++; continue; }
      if (seen.has(id) || (row.stripe_session_id && s.id !== row.stripe_session_id)) { totals.duplicates++; continue; }
      seen.add(id);
      if (row.status === 'ready') {
        totals.ready++;
        if (row.delivered) {
          const label = row.source || 'unknown';
          totals.delivered[label] = (totals.delivered[label] || 0) + 1;
        }
      }
    }
    return totals;
  } finally { db.close(); }
}

reconcile(Number(process.argv[2] || 30)).then(t => console.log(JSON.stringify(t))).catch(err => {
  console.error('Reconciliation unavailable:', err.type || err.name);
  process.exitCode = 1;
});
