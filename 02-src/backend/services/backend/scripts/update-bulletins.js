#!/usr/bin/env node
// Copy NHTSA's manufacturer communications into a small SQLite database.
//   node scripts/update-bulletins.js /data/bulletins.db
// The new copy replaces the old one only when it is complete.

const fs = require('fs');
const os = require('os');
const Database = require('better-sqlite3');
const { makeKey } = require('../officialRecords.js');
const { download, linesOf, tidy } = require('./update-recalls.js');

const SOURCES = ['2025-2026', '2020-2024', '2015-2019'].map((years) => `https://static.nhtsa.gov/odi/ffdd/tsbs/TSBS_RECEIVED_${years}.zip`);
const LEAST = 130_000; // 143,450 kept on 2026-12-25
// Left out: owner letters, sales notices, software and emissions notices.
const KEPT = new Set(['Service Bulletin/Repair Instructions', 'Warranty Program/Extension', 'Service Campaign']);
const NO_SUMMARY = /^SUMMARY TO BE PROVIDED/i;

/** The columns of a repair bulletin, or null for any other line. NHTSA's TSBS.txt names them. */
function bulletinRow(line) {
  const f = line.replace(/\r$/, '').split('\t');
  return f.length === 14 && /^\d+$/.test(f[0]) && /^\d{8}$/.test(f[4]) && KEPT.has(f[6]) && /^(19|20)\d\d$/.test(f[9]) && f[13].trim() && !NO_SUMMARY.test(f[13]) ? f : null;
}

/** @param sources - yields { text, date }; the newest file comes first and dates the copy */
async function build(file, sources, least = LEAST) {
  const draft = `${file}.new`;
  fs.rmSync(draft, { force: true });
  const db = new Database(draft); // on disk: 4 million listings
  try {
    db.exec(`
      PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE bulletins (id INTEGER PRIMARY KEY, doc TEXT, date TEXT, type TEXT, component TEXT, summary TEXT);
      CREATE TABLE names (id INTEGER PRIMARY KEY, make TEXT, year INTEGER, model TEXT, UNIQUE (make, year, model));
      CREATE TABLE listings (name INTEGER, bulletin INTEGER, PRIMARY KEY (name, bulletin)) WITHOUT ROWID;
      BEGIN;`);
    const bulletin = db.prepare('INSERT OR IGNORE INTO bulletins VALUES (?, ?, ?, ?, ?, ?)');
    const name = db.prepare('INSERT INTO names (make, year, model) VALUES (?, ?, ?)');
    const listing = db.prepare('INSERT OR IGNORE INTO listings VALUES (?, ?)');
    const seen = new Set();
    const names = new Map();
    let asOf = null;
    for await (const { text, date } of sources) {
      asOf ??= date;
      let last = '';
      for await (const lines of linesOf(text)) {
        for (const line of lines) {
          const f = bulletinRow(line);
          if (!f) continue;
          const id = Number(f[0]);
          if (!seen.has(id)) {
            seen.add(id);
            bulletin.run(id, tidy(f[3]), f[4].replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'), f[6], tidy(f[10]).toLowerCase(), tidy(f[13]));
          }
          const key = `${f[7]}\t${f[9]}\t${f[8]}`;
          if (`${id}\t${key}` === last) continue; // one line per component
          last = `${id}\t${key}`;
          if (!names.has(key)) {
            const [make, year, model] = [makeKey(f[7]), Number(f[9]), tidy(f[8])];
            const same = `${make}\n${year}\n${model}`;
            if (!names.has(same)) names.set(same, name.run(make, year, model).lastInsertRowid);
            names.set(key, names.get(same));
          }
          listing.run(names.get(key), id);
        }
      }
    }
    db.prepare("INSERT INTO meta VALUES ('as_of', ?)").run(asOf);
    db.exec('COMMIT');
    if (seen.size < least) throw new Error(`Only ${seen.size} bulletins were read, so the old copy stays`);
    db.close();
    fs.renameSync(draft, file);
    return { count: seen.size, asOf };
  } finally {
    if (db.open) db.close();
    fs.rmSync(draft, { force: true });
  }
}

async function main(file) {
  if (!file) throw new Error('Name the database file to write');
  os.setPriority(10); // customers come first
  const { count, asOf } = await build(file, download(SOURCES));
  console.log(`${count} bulletins, NHTSA file of ${asOf}`);
}

if (require.main === module) {
  main(process.argv[2]).catch((err) => { console.error(err.message); process.exit(1); });
}

module.exports = { build };
