import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const sample = JSON.parse(readFileSync(new URL('./report-sample.json', import.meta.url), 'utf8'));
const firstTest = sample.plan.tests[0];

async function open(page: Page, report: object = sample) {
  await page.route('**/analytics.intentsolutions.io/**', (route) => route.abort());
  await page.route('**/analysisStatus', (route) => route.fulfill({ json: { status: 'ready' } }));
  await page.route('**/reports/content?*', (route) => route.request().headers()['x-report-key'] === 'key_test'
    ? route.fulfill({ json: report }) : route.fulfill({ status: 403, json: {} }));
  await page.goto('/report/diag_test#key_test');
  await expect(page.locator('.live-report h1')).toBeVisible();
}

test('a phone shows the decision and the next test without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(sample.plan.headline);
  for (const part of [page.getByRole('heading', { level: 1 }), page.locator('.next-test')]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('recording a result by keyboard explains it, moves to the next test and survives a reload', async ({ page }) => {
  await open(page);
  await page.getByRole('group', { name: firstTest.name }).getByRole('radio', { name: 'Not done' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#test-1 .means')).toContainText(firstTest.pass.means);
  await expect(page.locator('.why')).toContainText(firstTest.pass.means);
  await expect(page.locator('.next-test')).toContainText(sample.plan.tests[1].name);
  await page.reload();
  await expect(page.locator('.next-test')).toContainText(sample.plan.tests[1].name);
});

test('what the shop sees has the tests and no prices', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Show the shop' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(firstTest.name);
  expect(await dialog.innerText()).not.toMatch(/\$|quote is/);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.shop-sheet')).toBeVisible();
  await expect(page.locator('.live-report main')).toBeHidden();
  expect(await page.locator('.shop-sheet').innerText()).not.toMatch(/\$/);
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
});

const diy = {
  ...sample,
  guide: {
    level: 'needs_experience',
    levelWhy: 'For a first repair, the hardest part is keeping the loaded suspension under control while you separate the joint. Your floor jack alone can’t support the truck safely, so plan on rated stands.',
    warnings: [
      { key: 'fuel', title: 'Fuel', text: 'Fuel vapor can catch fire from a spark you never see.' },
      { key: 'raised', title: 'Working under a raised machine', text: 'Never get under anything held up only by a jack.' },
    ],
    checks: [
      { kind: 'look', name: 'Look for a loose hose', how: ['Look along the intake hose for a gap or a split.'], tells: 'A split points toward an air leak.', title: 'Look', rule: 'Everything switched off and cool. Touch nothing.' },
      { kind: 'recall', name: 'When the shake happens', how: ['Write down the speed you remember.'], tells: 'Only at idle points toward a misfire.', title: 'Write down what you noticed', rule: 'Do not run the machine to make it happen again.' },
    ],
    tests: sample.plan.tests.map((t: { name: string }, i: number) => ({ name: t.name, why: 'Shows whether the coil is at fault.', pass: { label: 'Moves', means: 'Points toward the coil.' }, fail: { label: 'Stays', means: 'Makes the coil less likely.' }, videos: `https://www.youtube.com/results?search_query=${i}` })),
    job: { name: 'Replace the coil', summary: 'A new coil restores the spark. Reach is the hard part.', tools: ['Ratchet'], parts: ['Coil, matched by VIN'], hours: [1, 2], lookUp: ['Coil bolt torque'], videos: 'https://www.youtube.com/results?search_query=job' },
  },
};

test('a do-it-yourself report shows whether you can do it and the first safe check without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, diy);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(sample.plan.causes[0].name);
  await expect(page.getByText('Needs some experience.')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.next-test')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.next-test')).toContainText('Look for a loose hose');
  await expect(page.locator('#check-1')).toContainText('Everything switched off and cool.');
  await expect(page.locator('#test-1')).toContainText('Shows whether the coil is at fault.');
  // How to do a hands-on test is left to the service manual.
  await expect(page.locator('#test-1')).not.toContainText(sample.plan.tests[0].how);
  await expect(page.locator('#test-1').getByRole('link', { name: 'Search YouTube for this test' })).toHaveAttribute('href', 'https://www.youtube.com/results?search_query=0');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/diy-390-top.png` });
    await page.getByLabel(/I’ve read these warnings/).check();
    await page.screenshot({ path: `${process.env.SHOTS}/diy-390.png`, fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${process.env.SHOTS}/diy-1440.png`, fullPage: true });
  }
});

test('the repair stays closed until the warnings are ticked, and shop advice is folded away', async ({ page }) => {
  await open(page, diy);
  const job = page.getByRole('region', { name: 'What the repair involves' });
  await expect(job).toContainText('Never get under anything held up only by a jack.');
  await expect(job.getByText('Replace the coil')).toHaveCount(0);
  await page.getByRole('link', { name: 'Read the dangers first' }).click();
  await expect(page.locator('#warnings')).toBeInViewport();
  await job.getByLabel(/I’ve read these warnings/).focus();
  await page.keyboard.press('Space');
  await expect(job.getByText('A new coil restores the spark.')).toBeVisible();
  await expect(job).toContainText('Allow 1 to 2 hours the first time.');
  await expect(page.getByRole('button', { name: 'Show the shop' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'What to tell the shop' })).toBeHidden();
  await page.getByText('If you take it to a shop').click();
  await expect(page.getByRole('heading', { name: 'What to tell the shop' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([]);
});

test('a safe repair needs no tick', async ({ page }) => {
  await open(page, { ...diy, guide: { ...diy.guide, warnings: [] } });
  await expect(page.getByText('A new coil restores the spark.')).toBeVisible();
  await expect(page.getByLabel(/I’ve read these warnings/)).toHaveCount(0);
});


const [likely, other] = sample.plan.causes;
const answer = (over: object = {}) => ({
  test: 0, outcome: 'fail', label: firstTest.fail.label, reading: 'It moved to cylinder 3', at: '2026-12-27T10:00:00.000Z', effect: 'settled', next: null, sameCause: false,
  changed: 'The misfire followed the coil, which counts against the first cause.',
  causes: [{ ...other, confidence: 91 }, { ...likely, confidence: 9 }, ...sample.plan.causes.slice(2)], ...over,
});

for (const [kind, report] of [['quote', sample], ['do-it-yourself', diy]] as const) {
  test(`a ${kind} owner sends a result and sees the causes ranked again`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const sent: object[] = [];
    await page.route('**/reports/update', (route) => {
      sent.push({ ...route.request().postDataJSON(), key: route.request().headers()['x-report-key'] });
      return sent.length === 1 ? route.fulfill({ status: 502, json: { error: 'We couldn’t work out an answer. This one was not counted, so try again.' } })
        : route.fulfill({ json: { left: 2, list: [answer()] } });
    });
    await open(page, { ...report, updates: { left: 3, list: [] } });
    const card = page.locator('#test-1');
    await card.locator('.choices input').nth(2).check();
    await card.getByRole('button', { name: 'Update my report with this' }).click();
    await card.getByLabel(/What did you see or measure/).fill('It moved to cylinder 3');
    if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/update-form-${kind}.png` });
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    await card.getByRole('button', { name: 'Update my report' }).click();
    await expect(card.getByRole('alert')).toContainText('not counted');
    await expect(card.getByLabel(/What did you see or measure/)).toHaveValue('It moved to cylinder 3');
    await card.getByRole('button', { name: 'Update my report' }).click();
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toContainText(`Your results point to ${other.name}`);
    await expect(heading).toBeInViewport({ ratio: 1 });
    await expect(heading).toBeFocused();
    await expect(page.locator('.answer')).toContainText('The misfire followed the coil');
    await expect(page.locator('.causes li').first()).toContainText('91%');
    await expect(page.locator('.causes li').first()).toContainText(`was ${other.confidence}%`);
    await expect(card).toContainText('It moved to cylinder 3');
    await expect(page.getByText('You have 2 updates left.')).toBeVisible();
    expect(sent[1]).toEqual({ submissionId: 'diag_test', test: 0, outcome: 'fail', reading: 'It moved to cylinder 3', key: 'key_test' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    if (process.env.SHOTS) {
      await page.screenshot({ path: `${process.env.SHOTS}/update-${kind}-390.png` });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.screenshot({ path: `${process.env.SHOTS}/update-${kind}-1440.png`, fullPage: true });
    }
  });
}

test('a repair outline written for another cause is taken out', async ({ page }) => {
  await open(page, { ...diy, updates: { left: 2, list: [answer()] } });
  const job = page.getByRole('region', { name: 'What the repair involves' });
  await expect(job).toContainText('Your results point somewhere else, so we took it out.');
  await expect(job).toContainText('Never get under anything held up only by a jack.');
  await expect(job.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByText('Can you do this yourself?')).toHaveCount(0);
  await expect(page.getByText('Do this next')).toHaveCount(0);
  await open(page, { ...diy, updates: { left: 2, list: [answer({ sameCause: true, causes: sample.plan.causes })] } });
  await page.reload();
  await page.getByRole('link', { name: 'See what the repair involves' }).click();
  await job.getByRole('checkbox').check();
  await expect(job).toContainText('A new coil restores the spark.');
});

test('a sent result comes back on another device, and after three there is no more to send', async ({ page }) => {
  await open(page, { ...sample, updates: { left: 0, list: [answer({ effect: 'no_change', next: 1, sameCause: true, causes: sample.plan.causes })] } });
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`Still most likely ${likely.name}`);
  await expect(page.locator('#test-1 .choices input').nth(2)).toBeChecked();
  await expect(page.locator('.next-test')).toContainText(sample.plan.tests[1].name);
  await expect(page.getByText('You have used all three updates.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Update my report|Something else/ })).toHaveCount(0);
});

test('links inside the page scroll without losing the private key', async ({ page }) => {
  await open(page);
  const address = page.url();
  const links = page.locator('.live-report a[href^="#"]');
  const targets = await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
  expect(targets.length).toBeGreaterThan(sample.plan.tests.length);
  for (const [i, target] of targets.entries()) {
    await links.nth(i).click();
    await expect(page.locator(target)).toBeInViewport();
    expect(page.url()).toBe(address);
  }
  await links.first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(targets[0])).toBeFocused();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(sample.plan.headline);
});

test('a report without a plan still opens', async ({ page }) => {
  await open(page, { ...sample, plan: null });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(sample.brief.cause);
  await expect(page.getByRole('button', { name: 'Show the shop' })).toHaveCount(0);
  await page.getByText('Primary diagnosis').click();
  await expect(page.getByText('cylinder 1 ignition fault')).toBeVisible();
});

test('has no automated accessibility violations', async ({ page }) => {
  await open(page);
  const found = async () => (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`);
  expect(await found()).toEqual([]);
  await page.getByRole('button', { name: 'Show the shop' }).click();
  expect(await found()).toEqual([]);
});

test('the owner can copy a shop link and turn it off', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const sent: unknown[] = [];
  await page.route('**/reports/shop-link', (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { shopKey: route.request().postDataJSON().on ? 'shop_key' : null } });
  });
  await open(page);
  await page.getByRole('button', { name: 'Copy shop link' }).click();
  await expect(page.getByText('Shop link copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/report\/diag_test\/shop#shop_key$/);
  await page.getByRole('button', { name: 'Turn off shop link' }).click();
  await expect(page.getByText('The shop link is off.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Turn off shop link' })).toHaveCount(0);
  expect(sent).toEqual([{ submissionId: 'diag_test', on: true }, { submissionId: 'diag_test', on: false }]);
});

test('the shop page fits a phone, prints on one page and explains a closed link', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/analytics.intentsolutions.io/**', (route) => route.abort());
  await page.route('**/reports/shop?*', (route) => route.request().headers()['x-shop-key'] === 'shop_key'
    ? route.fulfill({ json: { machine: sample.machine, tests: sample.plan.tests } }) : route.fulfill({ status: 403, json: {} }));
  await page.goto('/report/diag_test/shop#shop_key');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Please run these tests before quoting parts.');
  await expect(page.getByText(firstTest.name)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/shop-390.png`, fullPage: true });
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await page.goto('about:blank');
  await page.goto('/report/diag_test/shop#old');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This link is turned off.');
});

for (const slug of ['semi', 'outboard', 'hvac']) {
  test(`the ${slug} sample is labelled, fits a phone and leads to the right form`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/analytics.intentsolutions.io/**', (route) => route.abort());
    // Production serves only files that exist, so the page needs its own.
    expect(await (await page.request.get(`/sample/${slug}/`)).text()).toContain('noindex,nofollow');
    await page.goto(`/sample/${slug}/`);
    await expect(page.getByText('Sample report.')).toBeInViewport();
    await expect(page.locator('.next-test')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: /Download PDF|link/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    await page.getByRole('link', { name: 'Start my report' }).last().click();
    await expect(page.locator('#diagnostic-form')).toBeInViewport();
    await expect(page.locator('.equipment-choice[aria-pressed=true]')).toHaveCount(1);
  });
}

test('the do-it-yourself sample is labelled, fits a phone and leads back to the choices', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/analytics.intentsolutions.io/**', (route) => route.abort());
  expect(await (await page.request.get('/sample/diy/')).text()).toContain('noindex,nofollow');
  await page.goto('/sample/diy/');
  await expect(page.getByText('We made up the owner and the problem.')).toBeInViewport();
  await expect(page.locator('.next-test')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/sample-diy.png`, fullPage: true });
  await page.getByRole('link', { name: 'Start my report' }).last().click();
  await expect(page.getByRole('button', { name: /I’m fixing it myself/ })).toBeVisible();
});

test('an unknown sample is not found', async ({ page }) => {
  await page.goto('/sample/none');
  await expect(page.getByText('404')).toBeVisible();
});

const recall = (n: number, over = {}) => ({
  id: `20V00000${n}`, url: `https://www.nhtsa.gov/recalls?nhtsaId=20V00000${n}`, date: '2020-01-02', component: `Engine part ${n}`,
  summary: `Defect ${n}.`, remedy: 'Dealers will replace it free.', models: ['CAMRY'], doNotDrive: false, parkOutside: false, ...over,
});
const withRecalls = (list: object[], related: string[] = []) => ({
  ...sample, recalls: { summary: 'Recalls: the summary.', vin: '', related, list },
});

test('recalls link to their record, with the related one first and the rest folded', async ({ page }) => {
  await open(page, withRecalls([1, 2, 3, 4, 5].map((n) => recall(n)), ['20V000005']));
  const section = page.getByRole('region', { name: 'Official recalls' });
  await expect(section.getByRole('listitem').first()).toContainText('Engine part 5');
  await expect(section.getByRole('listitem').first()).toContainText('May relate to your problem');
  await expect(section.getByRole('link', { name: 'NHTSA recall 20V000005' })).toHaveAttribute('href', 'https://www.nhtsa.gov/recalls?nhtsaId=20V000005');
  await section.getByText('2 more recalls').click();
  await expect(section.getByRole('link', { name: 'NHTSA recall 20V000004' })).toBeVisible();
  await expect(page.locator('.report-hero')).toContainText('This may be a free repair.');
  await expect(page.getByText('Recall warning.')).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});

test('a do-not-drive recall is shown beside the decision', async ({ page }) => {
  await open(page, withRecalls([recall(1), recall(2, { doNotDrive: true })]));
  await expect(page.locator('.report-hero')).toContainText('should not be driven until');
  await expect(page.getByRole('region', { name: 'Official recalls' }).getByRole('listitem').first()).toContainText('Do not drive until repaired');
});

test('a machine NHTSA does not cover says so and lists nothing', async ({ page }) => {
  await open(page, { ...withRecalls([]), recalls: { summary: 'Recalls: not verified. Ask the manufacturer.', vin: '', related: [], list: [] } });
  const section = page.getByRole('region', { name: 'Official recalls' });
  await expect(section).toContainText('Not verified');
  await expect(section.getByRole('listitem')).toHaveCount(0);
});

const bulletin = { id: 11016570, doc: 'T-SB-0001-20', url: 'https://static.nhtsa.gov/odi/tsbs/2020/MC-11016570-0001.pdf', date: '2020-03-02', type: 'Service Bulletin/Repair Instructions', component: 'engine', summary: 'Some vehicles may shake at idle after a cold start.', models: ['CAMRY'] };

test('a matching service bulletin opens its document', async ({ page }) => {
  await open(page, { ...sample, bulletins: { summary: 'Service bulletins: the summary.', list: [bulletin, { ...bulletin, id: 2, doc: 'ZE8', type: 'Warranty Program/Extension' }] } });
  const section = page.getByRole('region', { name: 'Manufacturer service bulletins' });
  await expect(section).toContainText('The summary.');
  await expect(section.getByRole('link', { name: 'Read bulletin T-SB-0001-20 (PDF)' })).toHaveAttribute('href', bulletin.url);
  await expect(section.getByRole('listitem').nth(1)).toContainText('ask a dealer whether yours is covered');
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});

test('no bulletin section where there is nothing to say', async ({ page }) => {
  await open(page, { ...sample, bulletins: { summary: '', list: [] } });
  await expect(page.getByRole('heading', { name: 'Official recalls' }).or(page.getByRole('heading', { name: 'The full report' })).first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Manufacturer service bulletins' })).toHaveCount(0);
});
