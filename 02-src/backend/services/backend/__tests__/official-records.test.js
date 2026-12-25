// Official recalls: cite only what NHTSA's file holds, and never let "we could
// not check" read as "there are none".
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { Readable } = require('stream');
const { build, unzipOne } = require('../scripts/update-recalls.js');
const { checkVin, sameModel, lookUp, recallSummary, vinNote, matchRecalls, recallLines, withoutUnlistedRecalls } = require('../officialRecords.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dpro-recalls-'));
const file = path.join(dir, 'recalls.db');
const TODAY = Date.parse('2026-12-25T12:00:00Z');

function line({ id, make, model, year, component = 'ENGINE', type = 'V', date = '20200102', drive = 'No', park = 'No' }) {
  const f = Array(29).fill('');
  Object.assign(f, { 1: id, 2: make, 3: model, 4: year, 6: component, 10: type, 15: date, 19: `Defect in ${id}.`, 20: 'Crash risk.', 21: 'Dealers will fix it.', 27: drive, 28: park });
  return f.join('\t');
}
const LINES = [
  line({ id: '20V000001', make: 'FORD', model: 'F-150', year: '2018' }),
  line({ id: '20V000001', make: 'FORD', model: 'F-150', year: '2018', component: 'FUEL SYSTEM:PUMP' }),
  line({ id: '21V000002', make: 'FORD', model: 'F-150', year: '2018', date: '20210102' }),
  line({ id: '19V000003', make: 'FORD', model: 'F-150', year: '2018', date: '20190102', drive: 'Yes' }),
  line({ id: '20V000004', make: 'CHEVROLET', model: 'SILVERADO 1500', year: '2016' }),
  line({ id: '20V000005', make: 'BMW', model: '3 SERIES', year: '2012' }),
  line({ id: '20V000006', make: 'BMW', model: '330I', year: '2018' }),
  line({ id: '20V000007', make: 'TOYOTA', model: 'CAMRY', year: '2017' }),
  line({ id: '20V000008', make: 'MAZDA', model: 'MAZDA3', year: '2015' }),
  line({ id: '20V000009', make: 'HONDA', model: 'ACCORD', year: '2003' }),
  line({ id: '20E000010', make: 'FORD', model: 'JACK', year: '2018', type: 'E' }),
  line({ id: '20V000011', make: 'VOLVO', model: 'VN', year: '2019' }),
  line({ id: '20V000012', make: 'VOLVO', model: 'VNL', year: '2019' }),
  line({ id: '20V000013', make: 'THOR MOTOR COACH', model: 'HURRICANE', year: '2018' }),
  line({ id: '20V000014', make: 'HARLEY-DAVIDSON', model: 'FLHXS', year: '2019' }),
  line({ id: '20V000015', make: 'MERCEDES-BENZ', model: 'C 300', year: '2017' }),
  line({ id: '20V000016', make: 'MERCEDES-BENZ', model: 'CLA 250', year: '2017' }),
  'a broken line',
];
const source = async function* (lines = LINES) { yield { text: Readable.from([Buffer.from(lines.join('\r\n'))]), date: '2026-12-25' }; };
const noVin = async () => { throw new Error('offline'); };
const look = (payload, options = {}) => lookUp({ equipmentType: 'automotive', ...payload }, { file, now: TODAY, fetchImpl: noVin, ...options });
const VIN = '1HGCM82633A004352';
const vinReply = (over = {}) => jest.fn(async () => ({ ok: true, json: async () => ({ Results: [{ Make: 'HONDA', Model: 'Accord', ModelYear: '2003', DisplacementL: '2.99', EngineCylinders: '6', ...over }] }) }));

beforeAll(() => build(file, source(), 1));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

test('lists every recall once, warnings first and then newest', async () => {
  const records = await look({ make: 'Ford', model: 'F150 XLT', year: '2018' });
  expect(records).toMatchObject({ status: 'found', asOf: '2026-12-25' });
  expect(records.recalls.map((r) => r.id)).toEqual(['19V000003', '21V000002', '20V000001']);
  expect(records.recalls[2]).toMatchObject({ component: 'Engine; fuel system: pump', date: '2020-01-02', models: ['F-150'], doNotDrive: false });
  expect(recallSummary(records)).toContain('lists 3');
});

test.each([
  ['F-150', 'F150 XLT', true], ['SILVERADO 1500', 'Silverado', true], ['F-250 SD', 'F-250 Super Duty', true],
  ['Q50', 'Q5', false], ['C300D', 'C300', false], ['TRANSIT', 'Transport', false], ['CAMRY', '', false],
])('"%s" and "%s" are the same model: %s', (a, b, same) => expect(sameModel(a, b)).toBe(same));

test('a make in front of the name and a nickname both match', async () => {
  expect((await look({ make: 'Mazda', model: '3', year: '2015' })).recalls).toHaveLength(1);
  expect((await look({ make: 'Chevy', model: 'Silverado', year: '2016' })).recalls).toHaveLength(1);
});

test('"none" needs the name to be in use around that year', async () => {
  const none = await look({ make: 'Toyota', model: 'Camry', year: '2018' });
  expect(none.status).toBe('none');
  expect(recallSummary(none)).toMatch(/lists none.*check your VIN/i);
  expect(await look({ make: 'BMW', model: 'Z4', year: '2018' })).toMatchObject({ status: 'unverified', reason: 'not_matched' });
});

test.each([
  ['a boat', { equipmentType: 'marine', make: 'Ford', model: 'F-150', year: '2018' }, {}, 'not_covered'],
  ['no year', { make: 'Ford', model: 'F-150' }, {}, 'missing_details'],
  ['an unknown model', { make: 'Ford', model: 'Zephyr', year: '2018' }, {}, 'not_matched'],
  ['no file', { make: 'Ford', model: 'F-150', year: '2018' }, { file: path.join(dir, 'gone.db') }, 'unavailable'],
  ['a damaged file', { make: 'Ford', model: 'F-150', year: '2018' }, { file: __filename }, 'unavailable'],
  ['a copy over a month old', { make: 'Ford', model: 'F-150', year: '2018' }, { now: TODAY + 40 * 86_400_000 }, 'unavailable'],
])('%s is "not verified", never "none"', async (_name, payload, options, reason) => {
  const records = await look(payload, options);
  expect(records).toMatchObject({ status: 'unverified', reason, recalls: [] });
  expect(recallSummary(records)).toMatch(/^Recalls: not verified\./);
});

test('the VIN service never receives the serial number or check digit', async () => {
  const fetchImpl = vinReply();
  const records = await look({ make: 'Honda', model: 'Accord', year: '2003', serialNumber: VIN }, { fetchImpl });
  expect(fetchImpl.mock.calls[0][0]).toContain('/1HGCM826*3A?');
  expect(records).toMatchObject({ vin: 'decoded', vinDiffers: false, status: 'found' });
  expect(vinNote(records)).toBe('The VIN is for a 2003 HONDA Accord (3.0 L, 6 cylinders).');
});

test('a VIN that disagrees with the form wins, and the customer is told', async () => {
  const records = await look({ make: 'Ford', model: 'F-150', year: '2018', serialNumber: VIN }, { fetchImpl: vinReply() });
  expect(records.recalls.map((r) => r.id)).toEqual(['20V000009']);
  expect(vinNote(records)).toContain('does not match');
});

test('a mistyped VIN is flagged and not sent; a serial number is left alone', async () => {
  const fetchImpl = vinReply();
  const typo = await look({ make: 'Ford', model: 'F-150', year: '2018', serialNumber: '1HGCM82643A004352' }, { fetchImpl });
  expect(typo).toMatchObject({ vin: 'invalid', status: 'found' });
  expect(vinNote(typo)).toContain('typing mistake');
  expect(fetchImpl).not.toHaveBeenCalled();
  expect(checkVin('SN-4471')).toBeNull();
});

test('a VIN service that is down does not cost the recalls', async () => {
  expect(await look({ make: 'Honda', model: 'Accord', year: '2003', serialNumber: VIN })).toMatchObject({ vin: 'unavailable', status: 'found' });
});

test.each([
  ['Volvo Trucks', 'VNL', '2019', ['20V000011', '20V000012']],
  ['Thor', 'Hurricane (Class A)', '2018', ['20V000013']],
  ['Harley-Davidson', 'Street Glide', '2019', ['20V000014']],
  ['Mercedes-Benz', 'C-Class', '2017', ['20V000015']],
  ['BMW', '3 Series', '2018', ['20V000006']],
])('the names in our form reach NHTSA\u2019s: %s %s', async (make, model, year, ids) => {
  expect((await look({ equipmentType: 'semi-trucks', make, model, year })).recalls.map((r) => r.id).sort()).toEqual(ids);
});

test('a match can only be a listed recall, and it changes the advice', async () => {
  const records = await look({ make: 'Ford', model: 'F-150', year: '2018' });
  expect(recallSummary(records)).not.toContain('like the one you reported');
  const complete = jest.fn(async () => JSON.stringify({ recalls: ['21V000002', '17V629000'] }));
  records.related = await matchRecalls(records, 'It stalls.', complete);
  expect(records.related).toEqual(['21V000002']);
  expect(recallSummary(records)).toMatch(/Recall 21V000002 describes a failure like the one you reported.*before you approve/);
  expect(await matchRecalls({ recalls: [] }, 'It stalls.', complete)).toEqual([]);
  expect(await matchRecalls(records, ' ', complete)).toEqual([]);
  expect(complete).toHaveBeenCalledTimes(1);
});

test('only listed recall numbers, or the customer\'s own, stay in the report', async () => {
  const records = await look({ make: 'Ford', model: 'F-150', year: '2018' });
  const clean = (text, customer) => withoutUnlistedRecalls(text, records, customer);
  expect(clean('See 20V-000 and 20V000001.')).toBe('See 20V-000 and 20V000001.');
  expect(clean('NHTSA recall 17V-629 and 17V629000 apply.')).toBe('NHTSA recall (recall number not verified) and (recall number not verified) apply.');
  expect(clean('The shop cited recall 17V629000.', 'Shop says 17V-629')).toContain('17V629000');
  expect(clean('Load test at 12V100 amps.')).toBe('Load test at 12V100 amps.');
  expect(withoutUnlistedRecalls('Recall 20V000001', null)).toBe('Recall (recall number not verified)');
});

test('the PDF gets a link for each recall', async () => {
  const lines = recallLines(await look({ make: 'Ford', model: 'F-150', year: '2018' }));
  expect(lines.list[0]).toMatchObject({ id: '19V000003', url: 'https://www.nhtsa.gov/recalls?nhtsaId=19V000003' });
  expect(lines.list[0].text).toContain('do not drive');
  expect(recallLines(null)).toBeNull();
});

test('a short download keeps the old copy', async () => {
  const before = fs.readFileSync(file);
  await expect(build(file, source(LINES.slice(0, 2)), 5)).rejects.toThrow('old copy stays');
  expect(fs.readFileSync(file).equals(before)).toBe(true);
});

test('reads the one file inside a zip, split anywhere, and refuses anything else', async () => {
  const text = LINES.join('\n');
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(8, 8);
  header.writeUInt16LE(5, 26);
  const zip = Buffer.concat([header, Buffer.from('a.txt'), zlib.deflateRawSync(text), Buffer.from('directory at the end')]);
  const read = async (buffer) => {
    let out = '';
    for await (const c of unzipOne(Readable.from([...buffer].map((b) => Buffer.from([b]))))) out += c;
    return out;
  };
  expect(await read(zip)).toBe(text);
  await expect(read(zip.subarray(0, 60))).rejects.toThrow('unexpected end');
  await expect(read(Buffer.from('<html>Service unavailable, please try again</html>'))).rejects.toThrow('Not the zip file');
});
