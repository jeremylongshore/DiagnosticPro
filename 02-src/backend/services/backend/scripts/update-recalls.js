#!/usr/bin/env node
// Copy NHTSA's recall files into a small SQLite database.
//   node scripts/update-recalls.js /data/recalls.db
// The new copy replaces the old one only when it is complete.

const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const { Readable, Transform } = require('stream');
const Database = require('better-sqlite3');
const { makeKey } = require('../officialRecords.js');

const SOURCES = ['FLAT_RCL_POST_2010', 'FLAT_RCL_PRE_2010'].map((name) => `https://static.nhtsa.gov/odi/ffdd/rcl/${name}.zip`);
const LEAST_CAMPAIGNS = 25_000; // 26,575 vehicle recalls on 2026-12-25

/** Each file is a zip holding one text file, so its text starts after one header. */
function skipZipHeader() {
  let head = Buffer.alloc(0);
  let started = false;
  return new Transform({
    transform(chunk, _enc, done) {
      if (started) return done(null, chunk);
      head = Buffer.concat([head, chunk]);
      if (head.length < 30) return done();
      if (head.readUInt32LE(0) !== 0x04034b50 || head.readUInt16LE(8) !== 8) return done(new Error('Not the zip file we expected'));
      const start = 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
      if (head.length < start) return done();
      started = true;
      return done(null, head.subarray(start));
    },
  });
}

/**
 * The text inside a one-file zip. The zip's index follows the data, so this ends
 * where the compressed data ends; a body that stops before that is an error.
 */
function unzipOne(body) {
  const header = skipZipHeader();
  const text = zlib.createInflateRaw({ chunkSize: 1 << 20 }); // the files inflate to 400 MB
  for (const part of [body, header]) part.on('error', (err) => text.destroy(err));
  text.on('close', () => { body.destroy(); header.destroy(); });
  return body.pipe(header).pipe(text);
}

const tidy = (text) => text.replace(/\s+/g, ' ').trim();

/** The columns of a vehicle recall, or null for any other line. NHTSA's RCL.txt names them. */
function vehicleRow(line) {
  const f = line.split('\t');
  return f.length >= 29 && f[10] === 'V' && /^\d{2}[A-Z]\d{6}$/.test(f[1]) ? f : null;
}

const asCampaign = (f) => ({
  id: f[1], date: f[15].replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'),
  summary: tidy(f[19]), consequence: tidy(f[20]), remedy: tidy(f[21]), components: new Set(), doNotDrive: 0, parkOutside: 0,
});

async function* linesOf(stream) {
  let rest = Buffer.alloc(0);
  for await (const chunk of stream) {
    const block = Buffer.concat([rest, chunk]);
    const end = block.lastIndexOf(10) + 1;
    rest = block.subarray(end);
    if (end) yield block.toString('utf8', 0, end - 1).split('\n');
  }
  if (rest.length) yield [rest.toString('utf8')];
}

/** @param sources - yields { text, date }; the newest file comes first and dates the copy */
async function build(file, sources, least = LEAST_CAMPAIGNS) {
  const db = new Database(':memory:');
  let asOf = null;
  try {
    db.exec(`
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE campaigns (id TEXT PRIMARY KEY, date TEXT, component TEXT, summary TEXT, consequence TEXT, remedy TEXT, doNotDrive INTEGER, parkOutside INTEGER) WITHOUT ROWID;
      CREATE TABLE vehicles (make TEXT, year INTEGER, model TEXT, campaign TEXT, PRIMARY KEY (make, year, model, campaign)) WITHOUT ROWID;
      BEGIN;`);
    const vehicle = db.prepare('INSERT OR IGNORE INTO vehicles VALUES (?, ?, ?, ?)');
    const campaigns = new Map(); // a campaign repeats its text on every one of its rows
    const vehicles = new Set();
    for await (const { text, date } of sources) {
      asOf ??= date;
      for await (const lines of linesOf(text)) {
        for (const line of lines) {
          const f = vehicleRow(line);
          if (!f) continue;
          if (!campaigns.has(f[1])) campaigns.set(f[1], asCampaign(f));
          const campaign = campaigns.get(f[1]);
          campaign.components.add(f[6]);
          if (f[27] === 'Yes') campaign.doNotDrive = 1;
          if (f[28].startsWith('Yes')) campaign.parkOutside = 1;
          const key = `${f[2]}\t${f[4]}\t${f[3]}\t${f[1]}`; // one line per component, so vehicles repeat
          if (vehicles.has(key)) continue;
          vehicles.add(key);
          vehicle.run(makeKey(f[2]), Number(f[4]), tidy(f[3]).replace(/^redundant /, ''), f[1]);
        }
      }
    }
    const insert = db.prepare('INSERT INTO campaigns VALUES (@id, @date, @component, @summary, @consequence, @remedy, @doNotDrive, @parkOutside)');
    for (const { components, ...row } of campaigns.values()) insert.run({ ...row, component: [...components].join('; ') });
    db.prepare("INSERT INTO meta VALUES ('as_of', ?)").run(asOf);
    db.exec('COMMIT');
    const count = campaigns.size;
    if (count < least) throw new Error(`Only ${count} recalls were read, so the old copy stays`);
    fs.writeFileSync(`${file}.new`, db.serialize());
    fs.renameSync(`${file}.new`, file);
    return { count, asOf };
  } finally {
    db.close();
  }
}

/** The inflated text of each source file. A failed download fails the read. */
async function* download(sources = SOURCES) {
  for (const url of sources) {
    const response = await fetch(url, { signal: AbortSignal.timeout(300_000) });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    yield { text: unzipOne(Readable.fromWeb(response.body)), date: new Date(response.headers.get('last-modified')).toISOString().slice(0, 10) };
  }
}

async function main(file) {
  if (!file) throw new Error('Name the database file to write');
  os.setPriority(10); // customers come first
  const { count, asOf } = await build(file, download());
  console.log(`${count} recalls, NHTSA file of ${asOf}`);
}

if (require.main === module) {
  main(process.argv[2]).catch((err) => { console.error(err.message); process.exit(1); });
}

module.exports = { build, unzipOne, download, linesOf, tidy };
