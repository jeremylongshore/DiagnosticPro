import { safetyWarnings, testToAskFor } from '../firstLook';

const report = (equipmentType: string, problemDescription: string, more = {}) =>
  ({ equipmentType, problemDescription, symptoms: [] as string[], errorCodes: '', shopRecommendation: '', ...more });

const warned = (kind: string, text: string, more = {}) => safetyWarnings(report(kind, text, more)).join(' ');

test.each([
  ['automotive', 'The brake pedal sinks to the floor', /don’t drive it/],
  ['gas-trucks', 'Steering feels loose on the highway', /steering feels loose/],
  ['automotive', 'Strong gasoline smell after parking', /don’t start the engine/],
  ['marine', 'I smell gas near the outboard', /bilge/],
  ['hvac', 'I smell gas by the furnace', /Leave, then call/],
  ['generator', 'It stalls after 15 minutes', /can start by itself/],
  ['generator', 'I smell gas near it', /Leave, then call/],
  ['rvs', 'Propane leak at the stove', /Leave, then call/],
  ['hvac', 'The breaker keeps tripping', /Don’t reset it/],
  ['semi-trucks', 'Low oil pressure light came on', /shut the engine off/],
  ['semi-trucks', 'SPN 3251 FMI 0', /most severe level/],
  ['motorcycles', 'It dies while riding', /stay off fast roads/],
  ['farm-ag', 'Smoke from the dash', /switch it off/],
  ['power-tools', 'Battery is swollen', /stop using and charging/],
  ['automotive', 'It shakes at idle, P0301', /check engine light flashes/],
])('%s: "%s" is warned about', (kind, text, expected) => expect(warned(kind, text)).toMatch(expected));

test('a symptom tick box alone is enough for a warning', () => {
  expect(warned('automotive', '', { symptoms: ['Brake problems'] })).toMatch(/don’t drive it/);
  expect(warned('rvs', '', { symptoms: ['Propane system issue'] })).toMatch(/Leave, then call/);
});

test('ordinary problems raise no alarm', () => {
  expect(warned('automotive', 'The radio has no sound')).toBe('');
  expect(warned('hvac', 'The upstairs rooms stay warm')).toBe('');
  expect(warned('semi-trucks', 'SPN 3216 FMI 10')).toBe('');
});

test('the shop’s own recommendation decides the test first', () => {
  const data = report('automotive', 'It overheats and clicks', { shopRecommendation: 'New head gasket' });
  expect(testToAskFor(data)).toMatch(/combustion gas test/);
});

test.each([
  ['automotive', 'P0301 at idle', /coil and plug/],
  ['gas-trucks', 'P0720, shop wants a transmission', /speed sensor/],
  ['semi-trucks', 'Misfire under load', /contribution test/],
  ['semi-trucks', 'Shop wants a new DPF', /soot and ash/],
  ['hvac', 'Not cooling', /capacitor/],
  ['generator', 'Overheats under load', /airflow|pressure while it runs/],
  ['hvac', 'What a price for this device', /What did you test/],
  ['marine', 'Shop quoted a new powerhead', /compression and leak-down/],
  ['electronics', 'Screen flickers', /What did you test/],
])('%s: "%s" gets a fitting test', (kind, text, expected) => expect(testToAskFor(report(kind, text))).toMatch(expected));
