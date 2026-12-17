const { snapshot } = require('../scripts/customer-ops');
const Database = require('better-sqlite3');

test('support queue separates test and zero amounts and conceals contact details', () => {
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE diagnostic_submissions(id, created_at, status, paid_at, stripe_session_id, amount_paid_cents, payload, retry_count)`);
  const insert = db.prepare("INSERT INTO diagnostic_submissions VALUES (?,datetime('now'),?,datetime('now'),?,?,?,0)");
  for (const [i, mode, amount] of [[1,'live',499],[2,'live',499],[3,'test',499],[4,'live',0]]) {
    insert.run(i, i === 1 ? 'failed' : 'ready', 'cs_' + mode + '_' + i, amount, '{"email":"A@example.org"}');
  }
  const report = snapshot(db, 30);
  expect(report.totals).toMatchObject({live_positive_orders:2, live_failed:1, repeat_live_emails:1, other_payment_records:2});
  expect(report.cases).toHaveLength(1);
  expect(JSON.stringify(report)).not.toContain('example.org');
  expect(snapshot(db,30,'a@example.org').cases).toHaveLength(4);
  db.close();
});
