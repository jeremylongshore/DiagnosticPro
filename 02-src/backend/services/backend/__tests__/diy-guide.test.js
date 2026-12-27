// The do-it-yourself guide: what the AI can make up is taken out, and every
// danger gets our own fixed warning whether or not the AI named it.
const { GUIDE_SCHEMA, checkGuide, makeGuide, guideView } = require('../diyGuide.js');
const { DANGERS, findDangers, warningsFor } = require('../diyWarnings.js');

const test1 = { name: 'Coil swap test', why: 'Cheap.', how: 'Swap coils.', pass: { label: 'Moves', means: 'Bad coil.' }, fail: { label: 'Stays', means: 'Next test.' } };
const plan = { causes: [{ name: 'Failed ignition coil' }], tests: [test1] };
const customer = '- Make: Honda\n- Serial: 1HGCM82633A004352';
const look = (how, kind = 'look') => ({ kind, name: `Check ${how.length}`, how: [how], tells: 'A split points toward a leak.' });
const raw = (over = {}, job = {}) => ({
  level: 'good_first_job', level_why: 'Easy to reach.', dangers: [],
  checks: [look('Look along the hose for a split.'), look('Look for a disconnected hose.')],
  tests: [{ test: 1, shows: 'Whether the coil is the cause.', results: [{ label: 'Stays', means: 'Makes the coil less likely.' }, { label: 'moves ', means: 'Points toward the coil.' }] }],
  job: { name: 'Replace the coil', summary: 'A new coil restores the spark.', tools: ['Ratchet'], parts: ['Ignition coil, matched by VIN'], hours_low: 0.5, hours_high: 1, look_up: ['Torque for the coil bolt'], ...job },
  ...over,
});
const check = (over, job, facts = {}) => checkGuide(raw(over, job), { plan, customer, ...facts });
const stage = (text) => check({}, { summary: text }).job.summary;

test.each([
  ['Tighten the bolts to 80 ft-lb.', 'Tighten the bolts to the service manual figure.'],
  ['Tighten to 45–55 N·m.', 'Tighten to the service manual figure.'],
  ['Torque to 106 inch-pounds, then 90 degrees.', 'Torque to the service manual figure, then the service manual figure.'],
  ['Fill to 35 psi.', 'Fill to the service manual figure.'],
  ['Set the gap to 0.028 in.', 'Set the gap to the service manual figure.'],
  ['Set the clearance to 1 mm.', 'Set the clearance to the service manual figure.'],
  ['Remove the 10 mm bolts and drain 5 quarts.', 'Remove the 10 mm bolts and drain 5 quarts.'],
  ['Let it cool to 90 degrees F.', 'Let it cool to 90 degrees F.'],
])('the repair gives no torque, pressure or gap figure: %s', (given, shown) => {
  expect(stage(given)).toBe(shown);
});

const kept = (how, kind) => check({ checks: [look(how, kind), look('Look for a split.'), look('Look for a leak on the ground.')] }).checks.length === 3;

test.each([
  'Start the engine and listen.', 'Open the radiator cap.', 'Wiggle the connector.', 'Remove the cover and look inside.', 'Look under the truck for a leak.',
  'Try pulling the hose.', 'Measure the voltage with a multimeter.', 'Clear the codes and see if they return.', 'Turn the key on.', 'Smell the dipstick.', 'Look at the belt with the engine running.', 'Take off the cap.',
])('a check that needs hands on the machine is thrown out: %s', (how) => {
  expect(kept(how, 'look')).toBe(false);
});

test.each([
  ['Look for a disconnected hose from outside.', 'look'], ['With the hood open, look at the drive belt.', 'look'], ['Photograph the starter from beside the fender.', 'photo'], ['Write down every code and message shown.', 'codes'],
  ['Note whether the noise came when you were driving over bumps.', 'recall'], ['Find the receipt for the battery that was replaced.', 'records'],
])('a safe check stays: %s', (how, kind) => {
  expect(kept(how, kind)).toBe(true);
});

test.each([['Start the engine and note the noise.', 'recall'], ['Find the receipt. Then remove the battery cover.', 'records'], ['Look for a leak.', 'touch']])('an order hidden in a memory or paperwork check is thrown out: %s', (how, kind) => {
  expect(kept(how, kind)).toBe(false);
});

test('every kind of check carries our own safety rule', () => {
  for (const kind of GUIDE_SCHEMA.properties.checks.items.properties.kind.enum) {
    const view = guideView(check({ checks: [look('Note the date.', kind), look('Note the model.', kind)] }), plan, {});
    expect(view.checks[0].rule.length).toBeGreaterThan(10);
  }
});

test('each result is matched to its own label, whatever order the AI wrote them in', () => {
  const [shown] = guideView(check(), plan, {}).tests;
  expect(shown.pass).toEqual({ label: 'Moves', means: 'Points toward the coil.' });
  expect(shown.fail).toEqual({ label: 'Stays', means: 'Makes the coil less likely.' });
});

test('a brake fluid type is never named, even in a test name', () => {
  expect(stage('It needs fresh DOT 4 brake fluid, or DOT 5.1.')).toBe('It needs fresh brake fluid, or brake fluid.');
  expect(guideView(check(), { ...plan, tests: [{ ...test1, name: 'Fresh DOT 4 and bleeding' }] }, {}).tests[0].name).toBe('Fresh brake fluid and bleeding');
});

test('part numbers and links are dropped, but codes, oil grades and the customer’s own serial stay', () => {
  expect(stage('Fit coil 90919-02244 (part no. 673-1303) from www.parts.example.com.')).toBe('Fit coil from');
  expect(stage('Clear P0301, use 15W-40 and quote 1HGCM82633A004352.')).toBe('Clear P0301, use 15W-40 and quote 1HGCM82633A004352.');
  expect(JSON.stringify(check({ level_why: 'See https://youtu.be/abc123' }))).not.toMatch(/https?:|youtu/);
});

test('a danger the AI missed is found in the words, and ordinary phrases do not raise one', () => {
  // The sample job is an ignition coil, so its own warning is always there.
  expect(check({}, { name: 'Replace the front brake caliper' }).dangers).toEqual(['brakes', 'ignition']);
  expect(findDangers([], 'Set the parking brake and press the brake pedal. Leave the brake set. Straighten the steering wheel. Check the high-voltage spark. Use brake cleaner and a breaker bar.')).toEqual([]);
  for (const work of ['Replace the brakes on both sides.', 'Release the brake line.', 'Hold the brake hose clear.', 'Fit the brake set screw.']) expect(findDangers([], work)).toEqual(['brakes']);
  expect(findDangers([], 'Check for leaks before you start the engine.')).toEqual([]);
  expect(findDangers(['raised'], 'Unplug the clock spring.')).toEqual(['airbags', 'raised']);
  expect(check({}, {}, { equipmentType: 'hvac' }).dangers).toEqual(['ignition', 'mains']);
  expect(check({ dangers: ['volcano'] }).dangers).toEqual(['ignition']);
  // A standby generator starts when the building power goes off, whatever the AI named.
  expect(check({}, {}, { equipmentType: 'power-tools', customer: 'Cummins RS20A home generator stalls' }).dangers).toContain('auto_start');
  expect(check({}, {}, { equipmentType: 'generator', customer: 'It stalls' }).dangers).toEqual(expect.arrayContaining(['auto_start', 'mains']));
  expect(check({}, {}, { equipmentType: 'rvs', customer: 'RV generator stalls' }).dangers).not.toContain('auto_start');
  expect(check({ dangers: ['auto_start'] }, {}, { equipmentType: 'marine' }).dangers).toEqual(['ignition']);
  expect(check({ dangers: ['mains'] }, {}, { equipmentType: 'marine' }).dangers).toEqual(['ignition']);
  expect(check({ dangers: ['high_voltage'] }, {}, { equipmentType: 'hvac' }).dangers).toEqual(['ignition', 'mains']);
  expect(check({ dangers: ['refrigerant'] }, {}, { equipmentType: 'automotive' }).dangers).toEqual(['ignition']);
  expect(check({}, { name: 'Recharge the refrigerant' }, { equipmentType: 'automotive' }).dangers).toEqual(['ignition', 'refrigerant']);
  expect(check({ dangers: ['mains'] }, {}, { equipmentType: 'rvs' }).dangers).toEqual(['ignition', 'mains']);
});

test.each([
  ['brakes', 'Bleed the brakes'], ['steering', 'Press out the ball joint'], ['airbags', 'Remove the airbag'], ['fuel', 'Open the fuel line'],
  ['high_voltage', 'Remove the hybrid battery'], ['mains', 'Test the capacitor'], ['gas', 'Clean the propane burner'], ['refrigerant', 'Recover the refrigerant'],
  ['hydraulics', 'Replace the hydraulic hose'], ['raised', 'Put it on jack stands'], ['exhaust', 'Start the engine and let it idle'], ['ignition', 'Swap the coil boots'],
])('%s has a warning and is found by its own words', (key, text) => {
  expect(findDangers([], text)).toContain(key);
  expect(warningsFor([key])[0].text.length).toBeGreaterThan(80);
});

test('every danger the AI can name has a warning', () => {
  expect(GUIDE_SCHEMA.properties.dangers.items.enum).toEqual(DANGERS);
  expect(warningsFor(DANGERS)).toHaveLength(13);
});

test('serious work is never called a good first job', () => {
  expect(check().level).toBe('good_first_job');
  expect(check({ dangers: ['fuel'] }).level).toBe('needs_experience');
  expect(check({ level: 'use_a_professional', dangers: ['fuel'] }).level).toBe('use_a_professional');
});

test('a guide without two safe checks or a job overview is not used', () => {
  expect(check({ checks: [] })).toBeNull();
  expect(check({ checks: [look('Look for a split.'), look('Start the engine.')] })).toBeNull();
  expect(check({}, { summary: '' })).toBeNull();
  expect(check({ tests: [] })).toBeNull();
  const results = (first) => check({ tests: [{ ...raw().tests[0], results: [first, raw().tests[0].results[0]] }] });
  expect(results({ label: 'Moves', means: 'Bad coil. Replace the coil.' })).toBeNull();
  expect(results({ label: 'Pass', means: 'Points toward the coil.' })).toBeNull();
  expect(check({ level: 'easy' })).toBeNull();
  expect(checkGuide(null, { plan, customer })).toBeNull();
  expect(check({}, { hours_low: 5, hours_high: 1 }).job.hours).toBeNull();
});

test('video links are YouTube searches built from the machine and the job', () => {
  const view = guideView(check(), plan, { year: '2016', make: 'Honda', model: 'Unknown' });
  expect(view.tests[0].videos).toBe('https://www.youtube.com/results?search_query=2016+Honda+Coil+swap+test');
  expect(view.job.videos).toBe('https://www.youtube.com/results?search_query=2016+Honda+Replace+the+coil');
  expect(guideView(null, plan, {})).toBeNull();
});

test('asks for the strict schema and passes on experience and tools', async () => {
  const complete = jest.fn().mockResolvedValue(JSON.stringify(raw()));
  expect(await makeGuide({ complete, report: 'R', customer, plan, experience: 'first time', tools: 'x'.repeat(900) })).toMatchObject({ version: 1 });
  const [messages, format] = complete.mock.calls[0];
  expect(format.json_schema).toMatchObject({ strict: true, schema: GUIDE_SCHEMA });
  expect(messages[1].content).toContain('Experience: first time');
  expect(messages[1].content).not.toContain('x'.repeat(301));
  await expect(makeGuide({ complete: async () => 'Sorry', report: '', customer, plan })).rejects.toThrow();
});

describe('the PDF', () => {
  const { buildReportMarkdown } = require('../reportWhiteglove.js');
  const { generateDiagnosticProPDF } = require('../reportPdfProduction.js');
  const { SECTIONS } = require('../reportSections.js');
  const submission = { id: 'diag_1_a', year: '2016', make: 'Honda', model: 'Accord', full_name: 'Pat Private', email: 'pat@mail.test', phone: '555-0100' };
  const sections = Object.fromEntries(SECTIONS.map(({ key }) => [key, `Body of ${key}.`]));
  const guide = guideView(check({ dangers: ['fuel'] }), plan, submission);

  test('puts the guide after page one and the shop sections last', () => {
    const md = buildReportMarkdown(submission, { ...sections, guide });
    const order = ['Start with safe check 1, Check 32', '# Fix it yourself', '## Safe check 1: Check 32', 'Everything switched off and cool', 'stop using the machine until someone qualified', '## Hands-on test: Coil swap test', 'Points toward the coil', '## Dangers in this repair', '## What the repair involves: Replace the coil', 'Body of technicalEducation', '# If you take it to a shop', 'Body of diagnosticVerification', 'Body of shopInterrogation', 'Body of negotiationTactics'];
    const at = order.map((words) => md.indexOf(words));
    expect(at).not.toContain(-1);
    expect(md).not.toContain(test1.how);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    for (const { key } of SECTIONS) expect(md).toContain(`{#${key}}`);
  });

  test('stays the same for other orders, and never prints the owner’s email or phone', () => {
    const md = buildReportMarkdown(submission, sections);
    expect(md).not.toMatch(/Fix it yourself|If you take it to a shop/);
    expect(md.indexOf('## 4. Questions For Your Shop')).toBeLessThan(md.indexOf('## 6. Cost Breakdown'));
    for (const text of [md, buildReportMarkdown(submission, { ...sections, guide })]) expect(text).not.toMatch(/mail\.test|555-0100/);
  });

  test('the backup renderer prints the guide too', async () => {
    const fs = require('fs');
    const dir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'dpro-diy-'));
    process.env.PDF_ENGINE = 'pdfkit';
    try {
      const text = async (analysis) => {
        const file = `${dir}/r.pdf`;
        await generateDiagnosticProPDF(submission, analysis, file);
        return require('child_process').execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ');
      };
      const shown = await text({ ...sections, guide });
      for (const words of ['Fix It Yourself', 'Fuel vapor can catch fire', 'Look along the hose for a split.', 'If you take it to a shop']) expect(shown).toContain(words);
      expect(await text(sections)).not.toContain('Fix It Yourself');
    } finally {
      delete process.env.PDF_ENGINE;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
