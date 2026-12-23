// Run inside the backend container when a customer needs their link again:
//   node scripts/report-link.js <submission id>            print the link
//   node scripts/report-link.js <submission id> --replace  close old links, print a new one
// The link opens the report. Send it only to the address on the order.
const { getDb } = require('../db');
const { reportKey, replaceReportKey, reportLink } = require('../reportLinks.js');

const [id, flag] = process.argv.slice(2);
const key = (flag === '--replace' ? replaceReportKey : reportKey)(getDb(), id || '');
if (!key) {
  console.error('No such order');
  process.exit(1);
}
console.log(reportLink(process.env.FRONTEND_URL || 'https://diagnosticpro.io', id, key));
