const { judge, knownFacts, numberFindings, checkReport, countByType } = require('../reportCheck');

const { recallSummary } = require('../officialRecords');
const { bulletinSummary } = require('../serviceBulletins');

const report = `1. PRIMARY DIAGNOSIS
- The thermostat is likely stuck, so test the **coolant** flow first.
- The regulator has failed.
- Your unit burns propane.
- SPN 3364 means the fuel rail pressure is low.
12. LIKELY CAUSES (RANKED)
- Stuck thermostat: 60%
- Low gas pressure: 55%`;
const customer = '- Problem: Stalls when hot. It runs on natural gas.';
const empty = { machine: [], codes: [], conflicts: [], overclaims: [] };
const run = (raw, extra = {}) => judge({ ...empty, ...raw }, { report, customer, facts: {}, checkedCodes: [], ...extra });

describe('report check', () => {
  test('a machine fact is wrong only against a source, and otherwise unverified', () => {
    const machine = [{ fact: 'cooling', value: 'liquid', quote: 'test the coolant flow first' }];
    const facts = knownFacts({ equipmentType: 'generator', make: 'Cummins Onan', model: 'RS20A' });
    expect(run({ machine }, { facts }).findings).toEqual([expect.objectContaining({ type: 'contradicted', detail: expect.stringContaining('Cummins specification sheet') })]);
    expect(run({ machine }).findings).toEqual([expect.objectContaining({ type: 'unverified' })]);
    expect(run({ machine: [{ ...machine[0], value: 'air' }] }, { facts }).findings).toEqual([]);
  });

  test.each([
    ['Generac', 'Protector Series', 'liquid'], ['Generac', 'RG04845ANAX', 'liquid'], ['Generac', 'G0070421', 'air'], ['Generac', 'g007043-10', 'air'],
    ['Kohler', 'RCA Series', 'air'], ['Honda', 'EU3000iS', 'air'],
    // Generac has sold both kinds as Guardian, so the name alone proves nothing.
    ['Generac', 'Guardian Series', undefined], ['Kohler', '20RCLA', undefined], ['Honda', '', undefined], ['Honda', undefined, undefined],
  ])('%s %s is cooled by: %s', (make, model, cooling) => {
    expect(knownFacts({ equipmentType: 'generator', make, model }).cooling?.value[0]).toBe(cooling);
  });

  test('reads a two-word fuel the same way on both sides', () => {
    const machine = [{ fact: 'fuel', value: 'natural_gas', quote: 'Your unit burns propane' }];
    expect(run({ machine }, { facts: { fuel: { value: ['natural_gas'], source: 'x' } } }).findings).toEqual([]);
  });

  test('takes engine facts from the VIN, except for an RV or a VIN that does not match', () => {
    const records = { vinSays: { engine: '6.7 L, 6 cylinders, Diesel' }, vinDiffers: false };
    expect(knownFacts({ equipmentType: 'diesel-trucks' }, records)).toMatchObject({ cylinders: { value: ['6'] }, fuel: { value: ['diesel'] } });
    expect(knownFacts({ equipmentType: 'rvs' }, records)).toEqual({});
    expect(knownFacts({ equipmentType: 'diesel-trucks' }, { ...records, vinDiffers: true })).toEqual({});
  });

  test('drops anything quoted from words that are not there', () => {
    const result = run({
      overclaims: [{ quote: 'The regulator has failed.', why: 'not tested' }, { quote: 'The engine is ruined.', why: 'made up' }],
      conflicts: [
        { quote: 'Your unit burns propane', against: 'customer', other: 'It runs on natural gas', why: 'fuel' },
        { quote: 'Your unit burns propane', against: 'report', other: 'It burns diesel fuel', why: 'made up' },
        { quote: 'Your unit burns propane', against: 'report', other: 'Your unit burns propane.', why: 'the same words' }],
    });
    expect(countByType(result.findings)).toEqual({ conflict: 1, overclaim: 1 });
    expect(result.dropped).toBe(3);
  });

  test('checks a code against its checked name and never calls an unknown code wrong', () => {
    const codes = [{ code: 'SPN 3364', quote: 'SPN 3364 means the fuel rail pressure is low', hedged: false, matches: 'different' }];
    expect(run({ codes }, { checkedCodes: [{ code: 'SPN 3364', meaning: 'DEF quality.' }] }).findings[0].type).toBe('contradicted');
    expect(run({ codes }).findings[0].type).toBe('unverified');
    expect(run({ codes: [{ ...codes[0], hedged: true }] }).findings).toEqual([]);
  });

  test('adds up percentages and compares the decision with the quoted items', () => {
    expect(numberFindings(report, null)).toEqual([expect.objectContaining({ detail: 'The ranked causes add up to 115%' })]);
    expect(numberFindings(report.replace('60%', '60% as the cause of the stall'), null)).toEqual([]);
    const alone = (line) => countByType(numberFindings(`12. LIKELY CAUSES (RANKED)\n- ${line}`, null));
    expect(alone('Coil: 98%')).toEqual({ overclaim: 1 });
    expect(alone('Coil: 20%. These do not add to 100%.')).toEqual({});
    const plan = { decision: 'approve', headline: 'Approve it', quote: [{ verdict: 'not_supported' }] };
    expect(countByType(numberFindings('', plan))).toEqual({ conflict: 1 });
  });

  test('does not read the lines our software added from official records', async () => {
    const records = { status: 'unverified', reason: 'not_covered', bulletins: { status: 'found', asOf: '2026-12-25', count: 40, list: [{ doc: 'A1' }] } };
    const ours = [recallSummary(records), bulletinSummary(records.bulletins)];
    const complete = jest.fn(async () => JSON.stringify(empty));
    await checkReport({ complete, report: `${report}\n- ${ours.join('\n- ')}\n- Ask the shop.`, customer, payload: {}, records });
    const asked = complete.mock.calls[0][0][1].content;
    expect(ours[1]).toContain('One describes a problem like yours');
    ours.forEach((line) => expect(asked).not.toContain(line));
    expect(asked).toContain('Ask the shop.');
  });

  test('an unusable reply is an error, for the caller to record', async () => {
    await expect(checkReport({ complete: async () => '{}', report, customer, payload: {} })).rejects.toThrow('not usable');
  });
});
