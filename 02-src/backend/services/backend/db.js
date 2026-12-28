const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'diagnosticpro.db');

let db;

/**
 * Get singleton SQLite DB (braves-style).
 * Initializes schema on first access with WAL mode.
 */
function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema(db);
    migrateSchema(db);
    console.log(`[db] SQLite initialized at ${DB_PATH}`);
  }
  return db;
}

function initSchema(db) {
  db.exec(`
    -- Main diagnostic submissions (flexible payload kept as JSON for compatibility)
    CREATE TABLE IF NOT EXISTS diagnostic_submissions (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'pending',
      price_cents INTEGER DEFAULT 499,
      payload TEXT,                 -- full original payload as JSON string
      req_id TEXT,
      ui_version TEXT,
      payload_key_count INTEGER,
      report_url TEXT,
      completed_at TEXT,
      analysis_summary TEXT,
      processing_started_at TEXT,
      last_error TEXT,
      error_at TEXT,
      stripe_session_id TEXT,
      paid_at TEXT,
      amount_paid_cents INTEGER,
      retry_count INTEGER DEFAULT 0,
      paid_via TEXT,
      whop_user_id TEXT,
      whop_membership_id TEXT,
      used_with_membership INTEGER DEFAULT 0,
      charged INTEGER,
      evidence_token_hash TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_submissions_status ON diagnostic_submissions(status);
    CREATE INDEX IF NOT EXISTS idx_submissions_created ON diagnostic_submissions(created_at);
    CREATE INDEX IF NOT EXISTS idx_submissions_email ON diagnostic_submissions(json_extract(payload, '$.email'));

    -- Analysis results (linked by submission id)
    CREATE TABLE IF NOT EXISTS analyses (
      id TEXT PRIMARY KEY,           -- same as submission id
      submission_id TEXT NOT NULL,
      status TEXT,
      full_analysis TEXT,
      sections TEXT,                 -- parsed sections as JSON
      report_path TEXT,
      detected_codes TEXT,           -- JSON array
      public_view_url TEXT,
      last_viewed_at TEXT,
      last_error TEXT,
      model TEXT,
      req_id TEXT,
      paid_via TEXT,
      framework_version TEXT,       -- report prompt framework (e.g. 'v2.0'); dataset versioning
      created_at TEXT,
      updated_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_analyses_submission ON analyses(submission_id);
    CREATE INDEX IF NOT EXISTS idx_analyses_status ON analyses(status);

    -- Customer-uploaded diagnostic photos. The actual file remains in the
    -- private uploads volume; this table intentionally stores only metadata
    -- and a volume-relative path, never a public URL.
    CREATE TABLE IF NOT EXISTS evidence (
      id TEXT PRIMARY KEY,
      submission_id TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'photo',
      path TEXT NOT NULL,
      original_name TEXT,
      mime TEXT NOT NULL,
      bytes INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'uploaded',
      derived_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (submission_id) REFERENCES diagnostic_submissions(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_evidence_submission ON evidence(submission_id);
    CREATE INDEX IF NOT EXISTS idx_evidence_submission_status ON evidence(submission_id, status);

    -- Report queue: one row per paid order, so a restart never loses one
    CREATE TABLE IF NOT EXISTS report_jobs (
      submission_id TEXT PRIMARY KEY,
      state TEXT NOT NULL,          -- queued | running | done | failed
      attempts INTEGER NOT NULL DEFAULT 0,
      run_after TEXT NOT NULL,
      lease_until TEXT,
      token TEXT,                   -- identifies the attempt holding the lease
      req_id TEXT,
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_report_jobs_state ON report_jobs(state, run_after);

    -- Test results an owner entered after the report, with the new answer. Three per order
    CREATE TABLE IF NOT EXISTS report_updates (
      submission_id TEXT NOT NULL,
      n INTEGER NOT NULL,           -- 1 to 3
      state TEXT NOT NULL,          -- running | done
      test INTEGER NOT NULL,        -- which of the plan's tests, from 0
      outcome TEXT NOT NULL,        -- pass | fail | other
      reading TEXT NOT NULL,
      answer TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (submission_id, n)
    );

    -- Token counts for each AI call made for an order (aiUsage.js)
    CREATE TABLE IF NOT EXISTS ai_usage (
      id INTEGER PRIMARY KEY,
      submission_id TEXT NOT NULL,
      step TEXT NOT NULL,           -- report | plan | guide | records | check | ...
      model TEXT NOT NULL,
      usage TEXT NOT NULL,          -- the provider's counts as JSON, no text
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ai_usage_submission ON ai_usage(submission_id);

    -- Money owed back for reports that could not be delivered
    CREATE TABLE IF NOT EXISTS refunds (
      stripe_session_id TEXT PRIMARY KEY,
      submission_id TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      state TEXT NOT NULL,          -- due | done
      attempts INTEGER NOT NULL DEFAULT 0,
      run_after TEXT NOT NULL,
      refund_id TEXT,
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Order emails, written with the event they report and sent afterwards
    CREATE TABLE IF NOT EXISTS emails (
      submission_id TEXT NOT NULL,
      kind TEXT NOT NULL,           -- paid | ready | refunded
      state TEXT NOT NULL,          -- due | sent | dropped | failed
      attempts INTEGER NOT NULL DEFAULT 0,
      run_after TEXT NOT NULL,
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (submission_id, kind)
    );

    -- Payments that bought nothing: the owner is alerted and settles them by hand
    CREATE TABLE IF NOT EXISTS payment_problems (
      stripe_session_id TEXT PRIMARY KEY,
      submission_id TEXT,
      reason TEXT NOT NULL,         -- no_submission_id | unknown_submission | paid_twice
      amount_cents INTEGER,
      created_at TEXT NOT NULL
    );

    -- Whop user records (tokens stored as in original; move to secrets rotation if needed)
    CREATE TABLE IF NOT EXISTS whop_users (
      id TEXT PRIMARY KEY,
      whop_id TEXT,
      username TEXT,
      email TEXT,
      is_member INTEGER DEFAULT 0,
      membership_id TEXT,
      access_token TEXT,
      refresh_token TEXT,
      last_verified TEXT,
      created_at TEXT,
      updated_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_whop_email ON whop_users(email);
  `);
}

// Columns the index.js write paths depend on. CREATE TABLE IF NOT EXISTS does
// nothing for a pre-existing table, so migrateSchema() ALTERs these in on boot
// when a live DB was created from an older schema. Idempotent by design.
const REQUIRED_COLUMNS = {
  diagnostic_submissions: {
    stripe_session_id: 'TEXT',
    paid_at: 'TEXT',
    amount_paid_cents: 'INTEGER',
    retry_count: 'INTEGER DEFAULT 0',
    paid_via: 'TEXT',
    whop_user_id: 'TEXT',
    whop_membership_id: 'TEXT',
    used_with_membership: 'INTEGER DEFAULT 0',
    charged: 'INTEGER',
    acquisition_source: 'TEXT',
    delivered_at: 'TEXT',
    evidence_token_hash: 'TEXT',
    report_key: 'TEXT',
    shop_key: 'TEXT'
  },
  analyses: {
    model: 'TEXT',
    req_id: 'TEXT',
    paid_via: 'TEXT',
    framework_version: 'TEXT',
    plan: 'TEXT',
    guide: 'TEXT',
    records: 'TEXT',
    checks: 'TEXT'
  }
};

/**
 * Idempotent startup migration: add any missing columns to existing tables.
 * Safe to run on every boot (PRAGMA table_info check before each ALTER).
 */
function migrateSchema(db) {
  for (const [table, columns] of Object.entries(REQUIRED_COLUMNS)) {
    const existing = new Set(
      db.prepare(`PRAGMA table_info(${table})`).all().map(col => col.name)
    );
    for (const [name, type] of Object.entries(columns)) {
      if (!existing.has(name)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
        console.log(`[db] migration: added column ${table}.${name}`);
      }
    }
  }
}

/**
 * Helper to run a transaction.
 * Usage: withTransaction(() => { ... })
 */
function withTransaction(fn) {
  const database = getDb();
  const transaction = database.transaction(fn);
  return transaction();
}

/**
 * Close DB (for tests/shutdown).
 */
function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = {
  getDb,
  withTransaction,
  closeDb,
  DB_PATH
};
