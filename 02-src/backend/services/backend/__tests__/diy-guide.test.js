// The do-it-yourself guide: what the AI can make up is taken out, and every
// danger gets our own fixed warning whether or not the AI named it.
const { GUIDE_SCHEMA, checkGuide, makeGuide, guideView } = require('../diyGuide.js');
const { DANGERS, findDangers, warningsFor } = require('../diyWarnings.js');

const test1 = { name: 'Coil swap test', why: 'Cheap.', how: 'Swap coils.', pass: { label: 'Moves', means: 'Bad coil.' }, fail: { label: 'Stays', means: 'Next test.' } };
const plan = { causes: [{ name: 'Failed ignition coil' }], tests: [test1] };
const customer = '- Make: Honda\n- Serial: 1HGCM82633A004352';
const raw = (over = {}, job = {}) => ({
  level: 'good_first_job', level_why: 'Easy to reach.', dangers: [],
  tests: [{ test: 1, tools: ['10 mm socket'], steps: ['Turn the engine off.', 'Swap coil 1 and 2.'], good: 'The code moves.', bad: 'The code stays.', stop: 'You smell burning.' }],
  job: { name: 'Replace the coil', stages: ['Unplug the coil.', 'Fit the new coil.'], tools: ['Ratchet'], parts: ['Ignition coil, matched by VIN'], hours_low: 0.5, hours_high: 1, look_up: ['Torque for the coil bolt'], ...job },
  ...over,
});
const check = (over, job, facts = {}) => checkGuide(raw(over, job), { plan, customer, ...facts });
const stage = (text) => check({}, { stages: [text, 'Finish.'] }).job.stages[0];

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

test('a test keeps its readings but loses tightening figures', () => {
  const steps = ['Refit the plug to 18 N·m.', 'Read the pressure. It should be 55 psi.'];
  expect(check({ tests: [{ ...raw().tests[0], steps }] }).tests[0].steps).toEqual(['Refit the plug to the service manual figure.', steps[1]]);
});

test('a long step keeps the safety check at its end', () => {
  const long = `${'Check the brakes before you drive. '.repeat(12)}Stop if the lever sinks.`;
  expect(stage(long)).toMatch(/Stop if the lever sinks\.$/);
  expect(check({ tests: [{ ...raw().tests[0], steps: [long] }] }).tests[0].steps[0]).toMatch(/Stop if the lever sinks\.$/);
});

test('part numbers and links are dropped, but codes, oil grades and the customer’s own serial stay', () => {
  expect(stage('Fit coil 90919-02244 (part no. 673-1303) from www.parts.example.com.')).toBe('Fit coil from');
  expect(stage('Clear P0301, use 15W-40 and quote 1HGCM82633A004352.')).toBe('Clear P0301, use 15W-40 and quote 1HGCM82633A004352.');
  expect(JSON.stringify(check({ level_why: 'See https://youtu.be/abc123' }))).not.toMatch(/https?:|youtu/);
});

test('a danger the AI missed is found in the words, and ordinary phrases do not raise one', () => {
  expect(check({}, { name: 'Replace the front brake caliper' }).dangers).toEqual(['brakes']);
  expect(findDangers([], 'Set the parking brake and press the brake pedal. Leave the brake set. Straighten the steering wheel. Check the high-voltage spark. Use brake cleaner and a breaker bar.')).toEqual([]);
  for (const work of ['Replace the brakes on both sides.', 'Release the brake line.', 'Hold the brake hose clear.', 'Fit the brake set screw.']) expect(findDangers([], work)).toEqual(['brakes']);
  expect(findDangers([], 'Check for leaks before you start the engine.')).toEqual([]);
  expect(findDangers(['raised'], 'Unplug the clock spring.')).toEqual(['airbags', 'raised']);
  expect(check({}, {}, { equipmentType: 'hvac' }).dangers).toEqual(['mains']);
  expect(check({ dangers: ['volcano'] }).dangers).toEqual([]);
});

test.each([
  ['brakes', 'Bleed the brakes'], ['steering', 'Press out the ball joint'], ['airbags', 'Remove the airbag'], ['fuel', 'Open the fuel line'],
  ['high_voltage', 'Remove the hybrid battery'], ['mains', 'Test the capacitor'], ['gas', 'Clean the propane burner'], ['refrigerant', 'Recover the refrigerant'],
  ['hydraulics', 'Replace the hydraulic hose'], ['raised', 'Put it on jack stands'], ['exhaust', 'Start the engine and let it idle'],
])('%s has a warning and is found by its own words', (key, text) => {
  expect(findDangers([], text)).toContain(key);
  expect(warningsFor([key])[0].text.length).toBeGreaterThan(80);
});

test('every danger the AI can name has a warning', () => {
  expect(GUIDE_SCHEMA.properties.dangers.items.enum).toEqual(DANGERS);
  expect(warningsFor(DANGERS)).toHaveLength(11);
});

test('serious work is never called a good first job', () => {
  expect(check().level).toBe('good_first_job');
  expect(check({ dangers: ['fuel'] }).level).toBe('needs_experience');
  expect(check({ level: 'use_a_professional', dangers: ['fuel'] }).level).toBe('use_a_professional');
});

test('a guide that skips a test, a stop sign or the repair is not used', () => {
  expect(check({ tests: [] })).toBeNull();
  expect(check({ tests: [{ ...raw().tests[0], test: 2 }] })).toBeNull();
  expect(check({ tests: [{ ...raw().tests[0], stop: '' }] })).toBeNull();
  expect(check({}, { stages: ['Swap it.'] })).toBeNull();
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
  const complete = jest.fn().mockResolvedValueOnce(JSON.stringify(raw())).mockResolvedValueOnce(JSON.stringify({ problems: [], guide: raw() }));
  expect(await makeGuide({ complete, report: 'R', customer, plan, experience: 'first time', tools: 'x'.repeat(900) })).toMatchObject({ version: 1 });
  const [messages, format] = complete.mock.calls[0];
  expect(format.json_schema).toMatchObject({ strict: true, schema: GUIDE_SCHEMA });
  expect(messages[1].content).toContain('Experience: first time');
  expect(messages[1].content).not.toContain('x'.repeat(301));
  await expect(makeGuide({ complete: async () => 'Sorry', report: '', customer, plan })).rejects.toThrow();
});

test('the safety review sees our warnings, and its corrected guide is the one used', async () => {
  const fixed = raw({ dangers: [] }, { stages: ['Chock the wheels.', 'Fit the coil.'] });
  const complete = jest.fn().mockResolvedValueOnce(JSON.stringify(raw({ dangers: ['fuel'] })))
    .mockResolvedValueOnce(JSON.stringify({ problems: [{ quote: 'a', why: 'b', fix: 'c' }], guide: fixed }));
  const guide = await makeGuide({ complete, report: 'R', customer, plan });
  expect(complete.mock.calls[1][0][1].content).toContain(warningsFor(['fuel'])[0].text);
  expect(guide).toMatchObject({ fixed: 1, job: { stages: ['Chock the wheels.', 'Fit the coil.'] } });
  // The review can add a danger but never take one away.
  expect(guide.dangers).toContain('fuel');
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
    const order = ['Do test 1, Coil swap test', '# Fix it yourself', 'Read these warnings first', '## Test 1: Coil swap test', '**When to stop:** You smell burning', 'if the tests point to it: Replace the coil', 'Body of nextStepsSummary', '# If you take it to a shop', 'Body of shopInterrogation', 'Body of negotiationTactics'];
    const at = order.map((words) => md.indexOf(words));
    expect(at).not.toContain(-1);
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
      for (const words of ['Fix It Yourself', 'Fuel vapor can catch fire', 'Step 2. Swap coil 1 and 2.', 'If you take it to a shop']) expect(shown).toContain(words);
      expect(await text(sections)).not.toContain('Fix It Yourself');
    } finally {
      delete process.env.PDF_ENGINE;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
