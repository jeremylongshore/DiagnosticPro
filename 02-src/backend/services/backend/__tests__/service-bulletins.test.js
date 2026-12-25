// Service bulletins: cite only what NHTSA's files hold and whose document opens.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');
const { build } = require('../scripts/update-bulletins.js');
const { lookUpBulletins, bulletinSummary, bulletinLines, withoutUnlistedBulletins, documentUrl } = require('../serviceBulletins.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpro-bulletins-'));
const file = path.join(dir, 'bulletins.db');
const TODAY = Date.parse('2026-12-25T12:00:00Z');
const REPAIR = 'Service Bulletin/Repair Instructions';
const F150 = [{ make: 'Ford', model: 'F-150 XLT', year: '2018' }];

const line = ({ id, doc = `D-${id}`, date = '20200102', type = REPAIR, make = 'FORD', model = 'F-150', year = '2018', component = 'POWER TRAIN', summary = 'Harsh shift when warm.' }) =>
  [id, '', '20200110', doc, date, '', type, make, model, year, component, '', '', summary].join('\t');
const LINES = [
  line({ id: 101, doc: '18-2268', summary: 'Harsh  shift from 1st to 3rd when warm.' }),
  line({ id: 101, doc: '18-2268', component: 'ELECTRICAL SYSTEM' }),
  line({ id: 102, date: '20210102', summary: 'Rattle at startup from the cam phasers.' }),
  line({ id: 103, date: '20220102', summary: 'Rattle at startup from the cam phasers!' }),
  line({ id: 104, type: 'Other', summary: 'Harsh shift owner letter.' }),
  line({ id: 105, summary: 'SUMMARY TO BE PROVIDED ON A FUTURE DATE.' }),
  line({ id: 106, make: 'TOYOTA', model: 'CAMRY', summary: 'Harsh shift.' }),
  line({ id: 107, year: '9999' }),
  'a broken line',
];
const source = async function* (lines = LINES) { yield { text: Readable.from([Buffer.from(lines.join('\r\n'))]), date: '2026-12-25' }; };
const urlOf = (id) => `https://static.nhtsa.gov/odi/tsbs/2020/MC-${id}-0001.pdf`;
const nhtsa = (documents = true) => jest.fn(async (url) => {
  const id = Number(/nhtsaId=(\d+)$/.exec(url)[1]);
  return { ok: true, json: async () => ({ results: [{ complaints: [{ nhtsaIdNumber: id }], manufacturerCommunications: [{ nhtsaIdNumber: id, associatedDocuments: documents ? [{ url: urlOf(id) }] : [] }] }] }) };
});
const picks = (...ids) => jest.fn(async () => JSON.stringify({ bulletins: ids.map((id) => ({ id, link: 'same_symptom' })) }));
const look = (problem, complete, options = {}, vehicles = F150) => lookUpBulletins(vehicles, problem, complete, { file, now: TODAY, fetchImpl: nhtsa(), ...options });

beforeAll(() => build(file, source(), 1));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

test('cites a matching bulletin with its own document, and only one the AI was shown', async () => {
  const complete = picks(101, 106, 999, 101);
  const found = await look('Harsh shifting when warm', complete);
  expect(found).toMatchObject({ status: 'found', asOf: '2026-12-25', count: 3 });
  expect(found.list).toEqual([expect.objectContaining({ id: 101, doc: '18-2268', date: '2020-01-02', url: urlOf(101), models: ['F-150'], summary: 'Harsh shift from 1st to 3rd when warm.' })]);
  const sent = complete.mock.calls[0][0][1].content;
  expect(sent).toContain('101 (F-150): power train');
  expect(sent).not.toMatch(/owner letter|FUTURE DATE|cam phasers/);
  expect(bulletinSummary(found)).toMatch(/hold 3 for this make.*One describes a problem like yours.*whether it applies/);
  expect(bulletinLines(found).list[0]).toMatchObject({ id: '18-2268', url: urlOf(101) });
});

test('a weaker link is not cited', async () => {
  const complete = jest.fn(async () => JSON.stringify({ bulletins: [{ id: 101, link: 'weaker' }] }));
  expect(await look('harsh shift', complete)).toMatchObject({ status: 'none', list: [] });
});

test('the same wording sent twice is one bulletin, the newest', async () => {
  const complete = picks(103);
  expect((await look('rattle at startup', complete)).list.map((b) => b.id)).toEqual([103]);
  expect(complete.mock.calls[0][0][1].content).not.toMatch(/^102 /m);
});

test('nothing in common is "none", without asking the AI', async () => {
  const complete = picks();
  const found = await look('window switch', complete);
  expect(found).toMatchObject({ status: 'none', list: [] });
  expect(bulletinSummary(found)).toContain('none that clearly describes');
  expect(complete).not.toHaveBeenCalled();
});

test.each([
  ['the document is missing', 'harsh shift', {}, { fetchImpl: nhtsa(false) }],
  ['NHTSA is down', 'harsh shift', {}, { fetchImpl: async () => { throw new Error('offline'); } }],
  ['the AI fails', 'harsh shift', { complete: async () => { throw new Error('busy'); } }, {}],
  ['there is no file', 'harsh shift', {}, { file: path.join(dir, 'gone.db') }],
  ['the copy is old', 'harsh shift', {}, { now: TODAY + 90 * 86_400_000 }],
  ['the model is unknown', 'harsh shift', { vehicles: [{ make: 'Ford', model: 'Zephyr', year: '2018' }] }, {}],
])('when %s it is "not verified", never "none"', async (_name, problem, { complete = picks(101), vehicles }, options) => {
  const found = await look(problem, complete, options, vehicles);
  expect(found).toMatchObject({ status: 'unverified', list: [] });
  expect(bulletinSummary(found)).toMatch(/^Service bulletins: not verified\./);
});

test('equipment NHTSA does not cover says nothing about bulletins', async () => {
  const found = await look('harsh shift', picks(), {}, []);
  expect(bulletinSummary(found)).toBe('');
  expect(bulletinLines(found)).toBeNull();
});

test('a link can only point at NHTSA', async () => {
  const reply = (url) => async () => ({ ok: true, json: async () => ({ results: [{ manufacturerCommunications: [{ nhtsaIdNumber: 1, associatedDocuments: [{ url }] }] }] }) });
  expect(await documentUrl(1, { fetchImpl: reply('https://static.nhtsa.gov/odi/a-1.pdf') })).toBe('https://static.nhtsa.gov/odi/a-1.pdf');
  for (const url of ['javascript:alert(1)', 'https://static.nhtsa.gov.example.com/a.pdf', 'https://static.nhtsa.gov/a.pdf) [x](y']) expect(await documentUrl(1, { fetchImpl: reply(url) })).toBeNull();
});

const GONE = '(bulletin number not verified)';
test.each([
  ['Toyota TSB-0094-18 (cold start misfire)', `Toyota TSB ${GONE} (cold start misfire)`],
  ['Toyota T‑SB‑0197‑18 describes it', `Toyota ${GONE} describes it`],
  ['Toyota TSB #T-SB-0027-18: "MIL ON"', `Toyota TSB #${GONE}: "MIL ON"`],
  ['Ford TSB 21-2050: Addresses', `Ford TSB ${GONE}: Addresses`],
  ['Toyota TSB EG-001-18: lean', `Toyota TSB ${GONE}: lean`],
  ['Cummins TSB 14‑012 or later', `Cummins TSB ${GONE} or later`],
  ['Paccar service bulletin E197 covers it', `Paccar service bulletin ${GONE} covers it`],
  ['Service Bulletin No. 04-005/15.', `Service Bulletin ${GONE}.`],
  ['Ford TSB 18-2268 applies', 'Ford TSB 18-2268 applies'],
  ['The shop cited TSB 99-1234', 'The shop cited TSB 99-1234'],
  ['Ask for any TSB for P0420', 'Ask for any TSB for P0420'],
  ['Is there a TSB P0420 covers?', 'Is there a TSB P0420 covers?'],
  ['bulletins 2018 and later', 'bulletins 2018 and later'],
  ['Test at 12-14 volts', 'Test at 12-14 volts'],
])('numbers in the report: %s', (text, expected) => {
  expect(withoutUnlistedBulletins(text, { list: [{ doc: '18-2268' }] }, 'They said TSB 99-1234')).toBe(expected);
});

test('a short download keeps the old copy and leaves nothing behind', async () => {
  const before = fs.readFileSync(file);
  await expect(build(file, source(LINES.slice(0, 1)), 5)).rejects.toThrow('old copy stays');
  expect(fs.readFileSync(file).equals(before)).toBe(true);
  expect(fs.readdirSync(dir)).toEqual(['bulletins.db']);
});
