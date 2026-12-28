// The report queue: a paid report is delivered once, whatever happens to the
// server, and an incomplete AI reply is never delivered at all.
const os = require('os');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dpro-jobs-'));
process.env.DB_PATH = path.join(tmpRoot, 'test.db');
process.env.REPORTS_DIR = path.join(tmpRoot, 'reports');
process.env.EVIDENCE_UPLOADS_DIR = path.join(tmpRoot, 'uploads');
process.env.LLM_API_KEY = 'sk-unit-test-fake-key-not-real';
process.env.PDF_ENGINE = 'pdfkit';
process.env.REPORT_RETRY_MS = '1';

const { completeReport, completePlan } = require('./helpers/complete-report.js');
const mockCreate = jest.fn(); // reports and photo descriptions
const mockPlan = jest.fn(); // the plan step that follows a report
const mockIsPlan = (body) => body.response_format?.type === 'json_schema';
jest.mock('openai', () => jest.fn().mockImplementation(() => ({
  chat: { completions: { create: (body) => (mockIsPlan(body) ? mockPlan(body) : mockCreate(body)) } },
})));

const request = require('supertest');
const { getDb, closeDb } = require('../db');
const app = require('../index.js');
const { Readable } = require('stream');
const { build } = require('../scripts/update-recalls.js');
const { build: buildBulletins } = require('../scripts/update-bulletins.js');
const { reportKey } = require('../reportLinks.js');
const { enqueueJob, claimJob, renewJob, ownsJob, settleJob, recoverJobs, createWorker } = require('../jobs.js');

const db = getDb();
const reply = (content, finish_reason = 'stop') => ({ choices: [{ finish_reason, message: { content } }] });
let n = 0;

function addSubmission(status = 'paid', database = db) {
  n += 1;
  const id = `diag_17304230000${String(n).padStart(2, '0')}_abcdef01`;
  const now = new Date().toISOString();
  database.prepare(`INSERT INTO diagnostic_submissions (id, status, payload, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`)
    .run(id, status, JSON.stringify({ equipmentType: 'automotive', make: 'Ford', model: 'F-150', symptoms: 'Rough idle' }), now, now);
  return id;
}
const submission = (id) => db.prepare('SELECT * FROM diagnostic_submissions WHERE id = ?').get(id);
const jobRow = (id) => db.prepare('SELECT * FROM report_jobs WHERE submission_id = ?').get(id);

async function until(check, what, ms = 20_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}
// A new address each time, so the route's rate limit does not count the suite as one caller.
let caller = 0;
const start = (id) => request(app).post('/analyzeDiagnostic')
  .set('X-Forwarded-For', `10.0.0.${caller += 1}`).send({ submissionId: id }).expect(200);

beforeEach(() => {
  mockCreate.mockReset();
  mockCreate.mockResolvedValue(reply(completeReport()));
  mockPlan.mockReset();
  mockPlan.mockResolvedValue(reply(JSON.stringify(completePlan())));
});
afterAll(() => {
  closeDb();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe('queue rules', () => {
  afterEach(() => db.prepare('DELETE FROM report_jobs').run());

  test('queueing twice keeps one job, and one claim takes it', () => {
    expect(enqueueJob(db, 'a')).toBe(true);
    expect(enqueueJob(db, 'a')).toBe(false);
    expect(claimJob(db).submission_id).toBe('a');
    expect(claimJob(db)).toBeNull();
    expect(enqueueJob(db, 'a')).toBe(false);
  });

  test('an expired lease is taken over and the old attempt cannot finish the job', () => {
    const t = Date.now();
    enqueueJob(db, 'a', null, t);
    const first = claimJob(db, t, 1000);
    expect(claimJob(db, t + 500, 1000)).toBeNull();
    const second = claimJob(db, t + 1000, 1000);
    expect(second.attempts).toBe(2);
    expect(ownsJob(db, first)).toBe(false);
    expect(renewJob(db, first)).toBe(false);
    expect(settleJob(db, first, null)).toBe('lost');
    expect(settleJob(db, second, null)).toBe('done');
  });

  test('retries wait, then the third failure is final', () => {
    let t = Date.now();
    enqueueJob(db, 'a', null, t);
    for (const expected of ['retry', 'retry', 'failed']) {
      const job = claimJob(db, t);
      expect(settleJob(db, job, new Error('no'), { now: t, retryMs: 1000 })).toBe(expected);
      expect(claimJob(db, t)).toBeNull();
      t += 10_000;
    }
    expect(claimJob(db, t)).toBeNull();
    expect(jobRow('a')).toMatchObject({ state: 'failed', attempts: 3, last_error: 'no' });
  });

  test('a job that kills the server every time still stops', async () => {
    enqueueJob(db, 'a');
    db.prepare("UPDATE report_jobs SET state = 'running', attempts = 3, lease_until = '2000' WHERE submission_id = 'a'").run();
    const run = jest.fn();
    const onError = jest.fn();
    const worker = createWorker({ db, run, onError });
    worker.wake();
    await until(() => onError.mock.calls.length, 'the failure');
    expect(run).not.toHaveBeenCalled();
    expect(onError.mock.calls[0][2]).toBe('failed');
  });

  test('boot adopts paid orders that never had a job and ignores the rest', () => {
    const paid = addSubmission('paid');
    const stuck = addSubmission('processing');
    addSubmission('pending');
    addSubmission('ready');
    addSubmission('failed');
    expect(recoverJobs(db).adopted).toBe(2);
    expect(db.prepare('SELECT submission_id AS id FROM report_jobs ORDER BY id').all().map((r) => r.id)).toEqual([paid, stuck].sort());
  });
});

test('a retry still runs when the clock steps back while it waits', async () => {
  // Its own database: a worker left over from another test could take the job.
  const own = new (require('better-sqlite3'))(':memory:');
  own.exec(db.prepare("SELECT sql FROM sqlite_master WHERE name = 'report_jobs'").get().sql);
  const realNow = Date.now;
  enqueueJob(own, 'a');
  const run = jest.fn().mockRejectedValueOnce(new Error('first try')).mockResolvedValue();
  const onError = () => { Date.now = () => realNow() - 60; };
  try {
    createWorker({ db: own, run, onError, retryMs: 5 }).wake();
    await until(() => own.prepare('SELECT state FROM report_jobs').get().state === 'done', 'the retry', 3000);
    expect(run).toHaveBeenCalledTimes(2);
  } finally {
    Date.now = realNow;
    own.close();
  }
});

describe('what reaches the customer', () => {
  jest.setTimeout(30_000);

  test.each([
    ['empty', reply('')],
    ['cut off by length', reply(completeReport(), 'length')],
    ['missing its last sections', reply(completeReport().split('\n\n').slice(0, 9).join('\n\n'))],
    ['without choices', {}],
  ])('a reply that is %s never becomes ready', async (_name, bad) => {
    mockCreate.mockResolvedValue(bad);
    const id = addSubmission();
    await start(id);
    await until(() => submission(id).status === 'failed', 'failure');
    expect(mockCreate).toHaveBeenCalledTimes(3);
    expect(jobRow(id)).toMatchObject({ state: 'failed', attempts: 3 });
    expect(fs.existsSync(path.join(process.env.REPORTS_DIR, `${id}.pdf`))).toBe(false);
  });

  test('one bad reply is retried with more room and the customer never sees a failure', async () => {
    mockCreate.mockResolvedValueOnce(reply(completeReport(), 'length'));
    const id = addSubmission();
    const seen = new Set();
    await start(id);
    await until(() => { seen.add(submission(id).status); return submission(id).status === 'ready'; }, 'ready');
    expect(seen).not.toContain('failed');
    expect(mockCreate.mock.calls.map(([body]) => body.max_tokens)).toEqual([8192, 16384]);
    expect(submission(id).last_error).toBeNull();
  });

  test('a failed PDF reuses the saved text instead of asking the AI again', async () => {
    const id = addSubmission();
    const blocker = path.join(process.env.REPORTS_DIR, `${id}.pdf`);
    fs.mkdirSync(blocker, { recursive: true }); // a folder in the way of the file
    await start(id);
    await until(() => submission(id).status === 'failed', 'failure');
    expect(mockCreate).toHaveBeenCalledTimes(1);
    fs.rmSync(blocker, { recursive: true });
    await start(id);
    await until(() => submission(id).status === 'ready', 'ready');
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(fs.statSync(blocker).size).toBeGreaterThan(1000);
    expect(mockPlan).toHaveBeenCalledTimes(1);
    const { plan } = db.prepare('SELECT plan FROM analyses WHERE id = ?').get(id);
    expect(JSON.parse(plan)).toMatchObject({ decision: 'no_quote', headline: 'Test the coil first.' });
  });

  test('recalls are looked up once, kept from the diagnosis, saved with the order and never made up', async () => {
    const row = Array(29).fill('');
    Object.assign(row, { 1: '20V000001', 2: 'FORD', 3: 'F-150', 4: '2018', 6: 'ENGINE', 10: 'V', 15: '20200102', 19: 'The engine may stall.', 21: 'Free repair.', 27: 'No', 28: 'No' });
    const file = path.join(tmpRoot, 'recalls.db');
    process.env.RECALLS_DB_PATH = file;
    process.env.BULLETINS_DB_PATH = path.join(tmpRoot, 'bulletins.db');
    const bulletin = ['900001', '', '20200110', '18-2268', '20200102', '', 'Service Bulletin/Repair Instructions', 'FORD', 'F-150', '2018', 'ENGINE', '', '', 'BULLETINTEXT: engine may stall, misfire, shake, start hard or run rough.'];
    const document = 'https://static.nhtsa.gov/odi/tsbs/2020/MC-900001-0001.pdf';
    const nhtsa = jest.spyOn(global, 'fetch').mockImplementation(async () => ({ ok: true, json: async () => ({ results: [{ manufacturerCommunications: [{ nhtsaIdNumber: 900001, associatedDocuments: [{ url: document }] }] }] }) }));
    const today = new Date().toISOString().slice(0, 10);
    const one = async function* (columns) { yield { text: Readable.from([Buffer.from(columns.join('\t'))]), date: today }; };
    await build(file, one(row), 1);
    await buildBulletins(process.env.BULLETINS_DB_PATH, one(bulletin), 1);
    try {
      mockCreate.mockResolvedValueOnce(reply('')).mockResolvedValue(reply(completeReport('See recall 20V000001 and recall 19V999000. Ford TSB 18-2268 and TSB 99-0001 apply. Confidence 90%.')));
      mockPlan.mockImplementation(async (body) => reply(JSON.stringify(
        { recall_match: { recalls: ['20V000001', '19V999000'] }, bulletin_match: { bulletins: [{ id: 900001, link: 'same_symptom' }] } }[body.response_format.json_schema.name] || completePlan())));
      const id = addSubmission();
      db.prepare("UPDATE diagnostic_submissions SET payload = json_set(payload, '$.year', '2018', '$.problemDescription', 'Engine shakes and stalls') WHERE id = ?").run(id);
      await start(id);
      await until(() => { if (mockCreate.mock.calls.length) fs.rmSync(file, { force: true }); return submission(id).status === 'ready'; }, 'ready');
      const prompts = mockCreate.mock.calls.map(([body]) => body.messages[1].content);
      expect(prompts).toHaveLength(2);
      for (const prompt of prompts) expect(prompt).not.toMatch(/20V000001|may stall|18-2268|BULLETINTEXT/);
      const saved = db.prepare('SELECT full_analysis, plan, records FROM analyses WHERE id = ?').get(id);
      expect(saved.full_analysis).toContain('See recall 20V000001 and recall (recall number not verified).');
      expect(saved.full_analysis).toContain('Recall 20V000001 describes a failure like the one you reported.');
      expect(JSON.parse(saved.records).related).toEqual(['20V000001']);
      expect(saved.full_analysis).toContain('Ford TSB 18-2268 and TSB (bulletin number not verified) apply.');
      expect(mockPlan).toHaveBeenCalledTimes(3); // two matches, one plan: the retry reused the matches
      expect(nhtsa.mock.calls.map(([url]) => url)).toEqual(['https://api.nhtsa.gov/safetyIssues/byNhtsaId?nhtsaId=900001']);
      const { body } = await request(app).get('/reports/content').query({ submissionId: id }).set('x-report-key', reportKey(db, id)).expect(200);
      expect(body.bulletins.list).toEqual([expect.objectContaining({ doc: '18-2268', url: document })]);
      expect(body.recalls.list).toEqual([expect.objectContaining({ id: '20V000001', url: 'https://www.nhtsa.gov/recalls?nhtsaId=20V000001' })]);
    } finally {
      delete process.env.RECALLS_DB_PATH;
      delete process.env.BULLETINS_DB_PATH;
      nhtsa.mockRestore();
    }
  });

  test.each([
    ['fails', () => Promise.reject(new Error('response_format is not supported'))],
    ['is not usable', () => Promise.resolve(reply('{}'))],
  ])('the report still arrives when the plan step %s', async (_name, answer) => {
    mockPlan.mockImplementation(answer);
    const id = addSubmission();
    await start(id);
    await until(() => submission(id).status === 'ready', 'ready');
    expect(db.prepare('SELECT plan, last_error FROM analyses WHERE id = ?').get(id)).toEqual({ plan: null, last_error: null });
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  describe('do-it-yourself orders', () => {
    const guide = JSON.stringify({
      level: 'good_first_job', level_why: 'Easy to reach.', dangers: [],
      checks: ['one', 'two'].map((n) => ({ kind: 'look', name: `Hose ${n}`, how: ['Look for a split.'], tells: 'A split points toward a leak.' })),
      tests: completePlan().tests.map((t, i) => ({ test: i + 1, shows: 'Whether it is the coil.', results: [{ label: t.pass.label, means: 'Points toward the coil.' }, { label: t.fail.label, means: 'Makes it less likely.' }] })),
      job: { name: 'Replace the coil', summary: 'A new coil restores the spark.', tools: [], parts: [], hours_low: 1, hours_high: 2, look_up: [] },
    });
    const asks = (name) => mockPlan.mock.calls.filter(([body]) => body.response_format.json_schema.name === name).length;
    const order = (over = {}) => {
      const id = addSubmission();
      db.prepare('UPDATE diagnostic_submissions SET payload = json_patch(payload, ?) WHERE id = ?').run(JSON.stringify({ reportFocus: 'diy', ...over }), id);
      return id;
    };
    const answer = (guides) => mockPlan.mockImplementation(async (body) => reply(
      body.response_format.json_schema.name === 'diy_guide' ? guides.shift() : JSON.stringify(completePlan())));

    test('the guide is written, saved and shown with the report', async () => {
      answer([guide]);
      const id = order({ diyExperience: 'first time' });
      await start(id);
      await until(() => submission(id).status === 'ready', 'ready');
      const { body } = await request(app).get('/reports/content').query({ submissionId: id }).set('x-report-key', reportKey(db, id)).expect(200);
      expect(body.guide).toMatchObject({ level: 'good_first_job', warnings: [], job: { name: 'Replace the coil', hours: [1, 2] } });
      expect(body.guide.tests[0].videos).toMatch(/^https:\/\/www\.youtube\.com\/results\?search_query=Ford\+F-150\+/);
    });

    test('a bad guide is tried again without paying for the report or plan twice', async () => {
      answer(['{}', guide]);
      const id = order();
      await start(id);
      await until(() => submission(id).status === 'ready', 'ready');
      expect([mockCreate.mock.calls.length, asks('repair_plan'), asks('diy_guide')]).toEqual([1, 1, 2]);
    });

    test('every AI call is counted against the order, retries included', async () => {
      const counted = (body) => ({ ...body, usage: { prompt_tokens: 10, completion_tokens: 5 } });
      const guides = ['{}', guide];
      mockCreate.mockResolvedValue(counted(reply(completeReport())));
      mockPlan.mockImplementation(async (body) => counted(reply(
        body.response_format.json_schema.name === 'diy_guide' ? guides.shift() : JSON.stringify(completePlan()))));
      const id = order();
      await start(id);
      await until(() => submission(id).status === 'ready', 'ready');
      const steps = db.prepare('SELECT step FROM ai_usage WHERE submission_id = ? ORDER BY id').all(id).map((r) => r.step);
      expect(steps).toEqual(['report', 'plan', 'guide', 'guide']);
    });

    test('an order whose guide never works is not delivered', async () => {
      answer(['{}', '{}', '{}']);
      const id = order();
      await start(id);
      await until(() => submission(id).status === 'failed', 'failure');
      expect(jobRow(id)).toMatchObject({ state: 'failed', attempts: 3 });
    });

    test('other orders never ask for one', async () => {
      const id = order({ reportFocus: 'work_order' });
      await start(id);
      await until(() => submission(id).status === 'ready', 'ready');
      expect(asks('diy_guide')).toBe(0);
    });
  });

  describe('the report check on trial', () => {
    const none = JSON.stringify({ machine: [], codes: [], conflicts: [], overclaims: [] });
    const saved = (id) => db.prepare('SELECT checks FROM analyses WHERE id = ?').get(id).checks;
    const checksAsked = () => mockPlan.mock.calls.filter(([body]) => body.response_format.json_schema.name === 'report_check').length;
    const answer = (check) => mockPlan.mockImplementation(async (body) => (
      body.response_format.json_schema.name === 'report_check' ? check() : reply(JSON.stringify(completePlan()))));
    afterEach(() => { delete process.env.REPORT_CHECK_TRIAL; });

    test('is off unless it is switched on', async () => {
      const id = addSubmission();
      await start(id);
      await until(() => jobRow(id).state === 'done', 'done');
      expect(checksAsked()).toBe(0);
    });

    test('starts after delivery, holds nothing up, and never reaches the customer', async () => {
      process.env.REPORT_CHECK_TRIAL = 'true';
      const id = addSubmission();
      let finish;
      let statusWhenAsked;
      answer(() => { statusWhenAsked = submission(id).status; return new Promise((resolve) => { finish = () => resolve(reply(none)); }); });
      await start(id);
      await until(() => finish && jobRow(id).state === 'done', 'delivery with the check still running');
      expect([statusWhenAsked, saved(id)]).toEqual(['ready', null]);
      finish();
      await until(() => saved(id), 'the record');
      expect(JSON.parse(saved(id))).toMatchObject({ version: 2, findings: [] });
      const { body } = await request(app).get('/reports/content').query({ submissionId: id }).set('x-report-key', reportKey(db, id)).expect(200);
      expect(body).not.toHaveProperty('checks');
    });

    test('a check that fails leaves a delivered order alone', async () => {
      process.env.REPORT_CHECK_TRIAL = 'true';
      answer(async () => { throw new Error('no answer'); });
      const id = addSubmission();
      await start(id);
      await until(() => checksAsked() && jobRow(id).state === 'done', 'done');
      await new Promise((r) => setTimeout(r, 50));
      expect(submission(id)).toMatchObject({ status: 'ready', last_error: null });
      expect([jobRow(id).attempts, saved(id)]).toEqual([1, null]);
    });
  });

  test('photo descriptions survive a retry without being paid for twice', async () => {
    const id = addSubmission();
    const now = new Date().toISOString();
    fs.mkdirSync(process.env.EVIDENCE_UPLOADS_DIR, { recursive: true });
    fs.writeFileSync(path.join(process.env.EVIDENCE_UPLOADS_DIR, 'p.png'), 'png');
    db.prepare(`INSERT INTO evidence (id, submission_id, path, mime, bytes, sha256, created_at, updated_at)
      VALUES ('ev1', ?, 'p.png', 'image/png', 3, 'x', ?, ?)`).run(id, now, now);
    const isVision = (body) => Array.isArray(body.messages[1].content);
    let analyses = 0;
    mockCreate.mockImplementation(async (body) => {
      if (isVision(body)) return reply(JSON.stringify({ caption: 'Cracked coil boot', ocr_text: null }));
      analyses += 1;
      return analyses === 1 ? reply('') : reply(completeReport());
    });
    await start(id);
    await until(() => submission(id).status === 'ready', 'ready');
    const calls = mockCreate.mock.calls.map(([body]) => body);
    expect(calls.filter(isVision)).toHaveLength(1);
    const prompts = calls.filter((b) => !isVision(b)).map((b) => b.messages[1].content);
    expect(prompts).toHaveLength(2);
    for (const prompt of prompts) expect(prompt).toContain('Cracked coil boot');
  });
});

test('killing the server in the middle of a report still delivers exactly one', async () => {
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'kill-'));
  const hold = path.join(dir, 'hold');
  const log = path.join(dir, 'llm.log');
  fs.writeFileSync(hold, '');
  fs.writeFileSync(log, '');
  const port = await new Promise((resolve) => {
    const probe = net.createServer().listen(0, () => {
      const { port: free } = probe.address();
      probe.close(() => resolve(free));
    });
  });
  const env = {
    ...process.env, NODE_ENV: 'test', PORT: String(port), DB_PATH: path.join(dir, 'k.db'),
    REPORTS_DIR: path.join(dir, 'reports'), FAKE_LLM_HOLD: hold, FAKE_LLM_LOG: log, STRIPE_SECRET_KEY: 'sk_test_unit',
  };
  delete env.STRIPE_WEBHOOK_SECRET;
  const boot = () => spawn('node', ['--require', path.join(__dirname, 'helpers', 'openai-preload.js'), 'index.js'],
    { cwd: path.join(__dirname, '..'), env, stdio: 'ignore' });
  const calls = () => fs.readFileSync(log, 'utf8').split('\n').length - 1;
  const url = `http://127.0.0.1:${port}`;
  const post = (route, body) => fetch(url + route, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const healthy = () => fetch(`${url}/healthz`).then((r) => r.ok, () => false);

  let server = boot();
  try {
    await until(healthy, 'first boot');
    const { submissionId } = await (await post('/saveSubmission', {
      payload: { equipmentType: 'automotive', make: 'Ford', model: 'F-150', symptoms: 'Rough idle' },
    })).json();
    const event = {
      id: 'evt_kill', type: 'checkout.session.completed',
      data: { object: { id: 'cs_test_kill', metadata: { submissionId }, amount_total: 499 } },
    };
    expect((await post('/stripeWebhookForward', event)).status).toBe(200);
    await until(() => calls() === 1, 'the AI call');

    const gone = new Promise((resolve) => { server.once('exit', resolve); });
    server.kill('SIGKILL');
    await gone;
    fs.rmSync(hold);
    server = boot();

    const status = async () => (await (await post('/analysisStatus', { submissionId })).json()).status;
    await until(healthy, 'second boot');
    await until(async () => (await status()) === 'ready', 'ready');
    expect(calls()).toBe(2);
    expect(await (await post('/stripeWebhookForward', event)).json()).toEqual({ received: true, duplicate: true });
    expect(calls()).toBe(2);
    expect(fs.readdirSync(env.REPORTS_DIR)).toEqual([`${submissionId}.pdf`]);
  } finally {
    server.kill('SIGKILL');
  }
}, 60_000);
