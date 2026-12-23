// Who may open a report. Each order has one random key. Whoever holds the key
// can trade it for PDF URLs that work for an hour. Customers get it as
// /report/<id>#<key>: browsers never send what follows the #, so the key stays
// out of server logs, analytics and referrers. Changing the key closes every
// link given out before.

const crypto = require('crypto');

const REPORT_KEY_HEADER = 'x-report-key';
const SHOP_KEY_HEADER = 'x-shop-key';
const URL_LIFETIME_S = 3600;

/** The order's key, created on first use. Null for an unknown order. */
function reportKey(db, submissionId) {
  db.prepare('UPDATE diagnostic_submissions SET report_key = ? WHERE id = ? AND report_key IS NULL')
    .run(crypto.randomBytes(24).toString('base64url'), submissionId);
  return db.prepare('SELECT report_key FROM diagnostic_submissions WHERE id = ?').get(submissionId)?.report_key ?? null;
}

/** Close every existing link and return the new key. */
function replaceReportKey(db, submissionId) {
  db.prepare('UPDATE diagnostic_submissions SET report_key = NULL WHERE id = ?').run(submissionId);
  return reportKey(db, submissionId);
}

const storedKey = (db, submissionId) =>
  db.prepare('SELECT report_key FROM diagnostic_submissions WHERE id = ?').get(String(submissionId))?.report_key;

function same(expected, given) {
  const [a, b] = [expected, given].map((value) => crypto.createHash('sha256').update(String(value)).digest());
  return crypto.timingSafeEqual(a, b);
}

function holdsKey(db, submissionId, given) {
  const key = storedKey(db, submissionId);
  return Boolean(key && given) && same(key, given);
}

// The shop's link has its own key, so it can never open the owner's report.
// Turning it off forgets the key; turning it on again makes a different one.
const shopKey = (db, submissionId) =>
  db.prepare('SELECT shop_key FROM diagnostic_submissions WHERE id = ?').get(String(submissionId))?.shop_key ?? null;

function setShopLink(db, submissionId, on) {
  if (on) {
    db.prepare('UPDATE diagnostic_submissions SET shop_key = ? WHERE id = ? AND shop_key IS NULL')
      .run(crypto.randomBytes(24).toString('base64url'), submissionId);
  } else {
    db.prepare('UPDATE diagnostic_submissions SET shop_key = NULL WHERE id = ?').run(submissionId);
  }
  return shopKey(db, submissionId);
}

function holdsShopKey(db, submissionId, given) {
  const key = shopKey(db, submissionId);
  return Boolean(key && given) && same(key, given);
}

const sign = (key, submissionId, expires) =>
  crypto.createHmac('sha256', key).update(`${submissionId}.${expires}`).digest('base64url');

/** One-hour URLs. Call only after holdsKey. */
function pdfUrls(db, submissionId, now = Date.now()) {
  const expires = Math.floor(now / 1000) + URL_LIFETIME_S;
  const query = `?expires=${expires}&signature=${sign(storedKey(db, submissionId), submissionId, expires)}`;
  return { downloadUrl: `/reports/download/${submissionId}${query}`, viewUrl: `/view/${submissionId}${query}` };
}

function urlIsValid(db, submissionId, { expires, signature }, now = Date.now()) {
  const key = storedKey(db, submissionId);
  return Boolean(key && signature) && Number(expires) * 1000 > now && same(sign(key, submissionId, expires), signature);
}

const reportLink = (base, submissionId, key) => `${base.replace(/\/+$/, '')}/report/${submissionId}#${key}`;

module.exports = { SHOP_KEY_HEADER, shopKey, setShopLink, holdsShopKey, REPORT_KEY_HEADER, URL_LIFETIME_S, reportKey, replaceReportKey, holdsKey, pdfUrls, urlIsValid, reportLink };
