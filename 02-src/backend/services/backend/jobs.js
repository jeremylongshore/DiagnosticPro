// Durable report jobs. A paid report must survive a restart, so the queue lives
// in SQLite and a running job holds a lease. One worker owns the database; the
// claim token stops an attempt that lost its lease from finishing a job.

const crypto = require('crypto');

const MAX_ATTEMPTS = 3;
const LEASE_MS = 60_000;
const POLL_MS = 5_000;
const CONCURRENCY = 2;
const RETRY_MS = 15_000; // multiplied by the attempt number

const iso = (ms) => new Date(ms).toISOString();

/** Queue a report. A queued or running job is left alone; a finished one restarts. */
function enqueueJob(db, submissionId, reqId = null, now = Date.now()) {
  return db.prepare(`
    INSERT INTO report_jobs (submission_id, state, attempts, run_after, req_id, created_at, updated_at)
    VALUES (@id, 'queued', 0, @now, @reqId, @now, @now)
    ON CONFLICT(submission_id) DO UPDATE SET
      state = 'queued', attempts = 0, run_after = @now, token = NULL, lease_until = NULL,
      last_error = NULL, req_id = excluded.req_id, updated_at = @now
    WHERE report_jobs.state IN ('done', 'failed')
  `).run({ id: submissionId, reqId, now: iso(now) }).changes === 1;
}

/** Take the oldest due job, or one whose worker stopped renewing its lease. */
function claimJob(db, now = Date.now(), leaseMs = LEASE_MS) {
  return db.transaction(() => {
    const job = db.prepare(`
      SELECT * FROM report_jobs
      WHERE (state = 'queued' AND run_after <= @now) OR (state = 'running' AND lease_until <= @now)
      ORDER BY created_at LIMIT 1
    `).get({ now: iso(now) });
    if (!job) return null;
    const token = crypto.randomUUID();
    db.prepare(`
      UPDATE report_jobs SET state = 'running', attempts = attempts + 1, token = ?, lease_until = ?, updated_at = ?
      WHERE submission_id = ?
    `).run(token, iso(now + leaseMs), iso(now), job.submission_id);
    return { ...job, attempts: job.attempts + 1, token };
  }).immediate();
}

function renewJob(db, job, now = Date.now(), leaseMs = LEASE_MS) {
  return db.prepare('UPDATE report_jobs SET lease_until = ? WHERE submission_id = ? AND token = ?')
    .run(iso(now + leaseMs), job.submission_id, job.token).changes === 1;
}

function ownsJob(db, job) {
  return Boolean(db.prepare("SELECT 1 FROM report_jobs WHERE submission_id = ? AND token = ? AND state = 'running'")
    .get(job.submission_id, job.token));
}

/**
 * Close an attempt. Returns 'done', 'retry', 'failed', or 'lost' when another
 * attempt has since taken the job over.
 */
function settleJob(db, job, error, { now = Date.now(), maxAttempts = MAX_ATTEMPTS, retryMs = RETRY_MS } = {}) {
  const outcome = !error ? 'done' : (job.attempts >= maxAttempts ? 'failed' : 'retry');
  const changed = db.prepare(`
    UPDATE report_jobs SET state = ?, run_after = ?, token = NULL, lease_until = NULL, last_error = ?, updated_at = ?
    WHERE submission_id = ? AND token = ?
  `).run(
    outcome === 'retry' ? 'queued' : outcome,
    iso(now + (outcome === 'retry' ? retryMs * job.attempts : 0)),
    error ? String(error.message || error).slice(0, 1000) : null,
    iso(now), job.submission_id, job.token,
  ).changes;
  return changed === 1 ? outcome : 'lost';
}

/**
 * Boot recovery. The process that held any lease is gone, so its jobs are due
 * now. Paid submissions with no job (paid under the old in-memory queue) get one.
 */
function recoverJobs(db, now = Date.now()) {
  const reclaimed = db.prepare("UPDATE report_jobs SET lease_until = ? WHERE state = 'running'").run(iso(now)).changes;
  const orphans = db.prepare(`
    SELECT s.id FROM diagnostic_submissions s LEFT JOIN report_jobs j ON j.submission_id = s.id
    WHERE s.status IN ('paid', 'processing', 'requeued') AND j.submission_id IS NULL
  `).all();
  for (const { id } of orphans) enqueueJob(db, id, null, now);
  return { reclaimed, adopted: orphans.length };
}

/**
 * @param {object} args
 * @param {(job) => Promise<void>} args.run - one attempt; throws to retry
 * @param {(job, error, outcome) => void} args.onError - outcome is 'retry' or 'failed'
 */
function createWorker({ db, run, onError, log = () => {}, leaseMs = LEASE_MS, pollMs = POLL_MS, retryMs = RETRY_MS, maxAttempts = MAX_ATTEMPTS }) {
  let active = 0;
  let timer = null;

  async function work(job) {
    const heartbeat = setInterval(() => renewJob(db, job, Date.now(), leaseMs), leaseMs / 3);
    heartbeat.unref();
    let error = null;
    try {
      // A server that dies on every attempt never reaches the catch below, so
      // the limit also has to hold when the job is picked up.
      if (job.attempts > maxAttempts) throw new Error(job.last_error || 'The server stopped during every attempt');
      await run(job);
    } catch (err) {
      error = err || new Error('unknown error');
    }
    clearInterval(heartbeat);
    const now = Date.now();
    const outcome = db.transaction(() => {
      const result = settleJob(db, job, error, { now, maxAttempts, retryMs });
      if (result === 'retry' || result === 'failed') onError(job, error, result);
      return result;
    })();
    log({ phase: 'reportJob', status: outcome, submissionId: job.submission_id, attempt: job.attempts, ...(error && { error: { message: error.message } }) });
    if (outcome === 'retry') wakeAt(now + retryMs * job.attempts);
  }

  function tick() {
    while (active < CONCURRENCY) {
      const job = claimJob(db, Date.now(), leaseMs);
      if (!job) return;
      active += 1;
      work(job)
        .catch((err) => log({ phase: 'reportJob', status: 'error', submissionId: job.submission_id, error: { message: err.message } }))
        .finally(() => { active -= 1; wake(); });
    }
  }

  // Timers and the wall clock can disagree, so check the time before waking: a
  // job that is not due yet would otherwise be left for the next poll.
  function wakeAt(due) {
    const wait = due - Date.now();
    if (wait > 0) setTimeout(() => wakeAt(due), wait).unref();
    else wake();
  }

  function wake() {
    setImmediate(() => {
      if (db.open) tick();
    });
  }

  return {
    wake,
    start() {
      log({ phase: 'reportJobRecovery', status: 'ok', ...recoverJobs(db) });
      timer = setInterval(wake, pollMs);
      timer.unref();
      wake();
    },
    stop() { clearInterval(timer); },
  };
}

module.exports = { enqueueJob, claimJob, renewJob, ownsJob, settleJob, recoverJobs, createWorker, MAX_ATTEMPTS };
