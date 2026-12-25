const { snapshot, funnel } = require('../scripts/customer-ops');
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

test('the funnel counts customers, not our tests, and only real money as a purchase', () => {
  const db = new Database(':memory:');
  db.exec('CREATE TABLE diagnostic_submissions(created_at, status, stripe_session_id, amount_paid_cents, delivered_at, payload)');
  const add = (email, status = 'pending', session = null, amount = null, delivered = null) =>
    db.prepare("INSERT INTO diagnostic_submissions VALUES (datetime('now'),?,?,?,?,?)").run(status, session, amount, delivered, JSON.stringify({ email }));
  add('pat@mail.test');
  add('pat@mail.test', 'ready', 'cs_live_1', 499, '2026-12-23');
  add('sam@mail.test', 'ready', 'cs_live_2', 499);
  add('sam@mail.test', 'refunded', 'cs_live_3', 499);
  add('lee@mail.test', 'ready', 'cs_live_4', 0, '2026-12-23');
  add('lee@mail.test', 'ready', 'cs_test_5', 499, '2026-12-23');
  for (const email of ['Someone+x@IntentSolutions.io', 'a@example.com', '', undefined]) add(email, 'ready', 'cs_live_9', 499, '2026-12-23');
  expect(funnel(db, 30)).toEqual({ our_own_tests: 4, form_finished: 6, paid: 3, report_ready: 2, downloaded: 1, refunded: 1 });
  db.close();
});
