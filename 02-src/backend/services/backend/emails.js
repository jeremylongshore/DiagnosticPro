// Order emails: payment received, report ready, payment refunded. Each is
// recorded in the same transaction as the event it reports, then sent and
// retried for a day, so a restart or a mail outage cannot lose the report link.

const nodemailer = require('nodemailer');
const { reportKey, reportLink } = require('./reportLinks.js');

const POLL_MS = 30_000;
const MAX_WAIT_MS = 60 * 60_000;
const GIVE_UP_MS = 24 * 60 * 60_000;
const iso = (ms) => new Date(ms).toISOString();

// One plain address. Commas or brackets could smuggle in more recipients.
const ADDRESS = /^[^\s@,;:<>()"\\]+@[^\s@,;:<>()"\\]+\.[^\s@,;:<>()"\\]+$/;

/** Record an email to send. Call inside the transaction for the event. */
function queueEmail(db, submissionId, kind, now = Date.now()) {
  db.prepare(`
    INSERT INTO emails (submission_id, kind, state, attempts, run_after, created_at, updated_at)
    VALUES (@id, @kind, 'due', 0, @now, @now, @now)
    ON CONFLICT(submission_id, kind) DO NOTHING
  `).run({ id: submissionId, kind, now: iso(now) });
}

// An email that no longer matches the order would mislead, so it is dropped.
const STILL_TRUE = { paid: ['paid', 'processing', 'requeued'], ready: ['ready'], refunded: ['refunded'] };

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function compose(kind, order, link) {
  const { year, make, model } = order.payload;
  const machine = [year, make, model].map(clean).filter(Boolean).join(' ') || 'your equipment';
  const amount = `$${((order.amount_paid_cents || 0) / 100).toFixed(2)}`;
  const keep = 'Keep this link private. Anyone who has it can open the report.';
  const { subject, lines, button } = {
    paid: {
      subject: `Order received: diagnostic report for ${machine}`,
      lines: [`We have your order for ${machine}. Your report is being written now, usually in a few minutes. You can close the page. We will email you when it is ready.`, keep],
      button: 'Check your report',
    },
    ready: {
      subject: `Your diagnostic report is ready: ${machine}`,
      lines: [`Your report for ${machine} is ready. Read it before you approve the repair.`, keep],
      button: 'Open your report',
    },
    refunded: {
      subject: `Refunded: diagnostic report for ${machine}`,
      lines: [`We could not finish your report for ${machine}, so we refunded your ${amount} in full. You do not need to do anything. Your bank decides how soon it appears, often 5 to 10 business days.`],
    },
  }[kind];
  const help = `Questions? Reply to this email. Order ${order.id}`;
  return {
    subject,
    text: [lines[0], button && `${button}:\n${link}`, ...lines.slice(1), help, 'DiagnosticPro'].filter(Boolean).join('\n\n'),
    html: `<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#f4f1ea;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f2933">
<div style="max-width:520px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #d8d2c4">
<p style="margin:0 0 20px;font-weight:bold">DiagnosticPro</p>
<p style="margin:0 0 20px">${escapeHtml(lines[0])}</p>
${button ? `<p style="margin:0 0 20px"><a href="${escapeHtml(link)}" style="display:inline-block;padding:14px 22px;background:#1f2933;color:#ffffff;text-decoration:none;font-weight:bold">${button}</a></p>` : ''}
${lines.slice(1).map((line) => `<p style="margin:0 0 20px">${escapeHtml(line)}</p>`).join('\n')}
<p style="margin:0;font-size:13px;color:#52606d">${escapeHtml(help)}</p>
</div></body></html>`,
  };
}

/** Mail settings from the environment, or null when mail is not set up. */
function mailTransport(env = process.env) {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !env.MAIL_FROM) return null;
  const port = Number(env.SMTP_PORT) || 465;
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

function createMailer({ db, transport, from, replyTo, siteUrl, log = () => {}, pollMs = POLL_MS }) {
  let running = null;
  let timer = null;

  async function send(row) {
    const found = db.prepare('SELECT id, status, payload, amount_paid_cents FROM diagnostic_submissions WHERE id = ?').get(row.submission_id);
    if (!found || !STILL_TRUE[row.kind].includes(found.status)) return 'dropped';
    const order = { ...found, payload: found.payload ? JSON.parse(found.payload) : {} };
    const to = String(order.payload.email ?? '').trim();
    if (!ADDRESS.test(to)) return 'dropped';
    await transport.sendMail({
      from: { name: 'DiagnosticPro', address: from },
      replyTo,
      to: { name: '', address: to },
      // The same ID on a repeat lets mail apps show one message, not two.
      messageId: `<${order.id}.${row.kind}@${from.split('@')[1]}>`,
      headers: { 'Auto-Submitted': 'auto-generated' },
      ...compose(row.kind, order, reportLink(siteUrl, order.id, reportKey(db, order.id))),
    });
    return 'sent';
  }

  async function drain(now) {
    const finish = db.prepare('UPDATE emails SET state = ?, last_error = ?, updated_at = ? WHERE submission_id = ? AND kind = ?');
    const due = db.prepare("SELECT * FROM emails WHERE state = 'due' AND run_after <= ? ORDER BY created_at").all(iso(now));
    for (const row of due) {
      const end = (state, error = null) => {
        finish.run(state, error, iso(now), row.submission_id, row.kind);
        log({ phase: 'email', status: state === 'failed' ? 'error' : 'ok', submissionId: row.submission_id, kind: row.kind, state });
      };
      if (now - Date.parse(row.created_at) > GIVE_UP_MS) {
        end('failed', row.last_error || 'Mail was not set up');
        continue;
      }
      try {
        end(await send(row));
      } catch (error) {
        // Mail servers put the address in their replies. Keep only the codes.
        const reason = [error.code, error.responseCode].filter(Boolean).join(' ') || 'send failed';
        if (error.code === 'EENVELOPE' && error.responseCode >= 500) {
          end('failed', reason); // the address does not exist
          continue;
        }
        const wait = Math.min(pollMs * 2 ** row.attempts, MAX_WAIT_MS);
        db.prepare('UPDATE emails SET attempts = attempts + 1, run_after = ?, last_error = ?, updated_at = ? WHERE submission_id = ? AND kind = ?')
          .run(iso(now + wait), reason, iso(now), row.submission_id, row.kind);
        log({ phase: 'email', status: 'error', submissionId: row.submission_id, kind: row.kind, error: { code: 'EMAIL_FAILED', message: reason } });
      }
    }
  }

  /** Send everything due. One pass at a time; callers during a pass share it. */
  function run(now = Date.now()) {
    running ||= drain(now).finally(() => { running = null; });
    return running;
  }
  const tick = () => {
    if (db.open) run().catch((error) => log({ phase: 'email', status: 'error', error: { message: error.message } }));
  };

  return {
    run,
    start() {
      if (!transport) {
        log({ phase: 'email', status: 'error', error: { code: 'MAIL_NOT_SET_UP', message: 'Customers will not get order emails' } });
        return;
      }
      timer = setInterval(tick, pollMs);
      timer.unref();
      tick();
    },
    // After the current transaction commits. Only once started.
    wake() { if (timer) setImmediate(tick); },
    stop() { clearInterval(timer); timer = null; },
  };
}

module.exports = { queueEmail, compose, mailTransport, createMailer };
