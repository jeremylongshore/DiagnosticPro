import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const recall = (id: string, more = {}) => ({
  id, url: `https://www.nhtsa.gov/recalls?nhtsaId=${id}`, date: '2019-02-13', component: 'Power train', summary: 'It may shift into first gear.',
  remedy: 'Dealers will update the software.', models: ['F-150'], doNotDrive: false, parkOutside: false, ...more,
});
const answer = (list = [recall('19V075000')]) => ({
  recalls: { summary: 'Recalls: NHTSA’s recall file lists some for this vehicle.', vin: '', related: [], list },
  codes: [{ code: 'P0720', meaning: 'Output Shaft Speed Sensor Circuit', verified: true }],
});

async function fill(page: Page, problem: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Cars & SUVs' }).click();
  await page.locator('#make').click();
  await page.getByRole('option', { name: 'Ford', exact: true }).click();
  await page.locator('#model').click();
  await page.getByRole('option', { name: 'F-150', exact: true }).click();
  await page.locator('#year').click();
  await page.getByRole('option', { name: '2013', exact: true }).click();
  await page.locator('#description').fill(problem);
}
const panel = (page: Page) => page.getByRole('region', { name: 'Your free first look' });

test('warnings, codes, recalls and a test appear before any name or payment', async ({ page }) => {
  const sent: Record<string, string>[] = [];
  await page.route('**/api/first-look', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: answer() }); });
  await fill(page, 'My brakes feel soft and Bob at the shop read P0720.');
  await expect(panel(page)).toContainText('have it towed', { ignoreCase: true });
  await expect(panel(page)).toContainText('Output Shaft Speed Sensor Circuit');
  await expect(panel(page)).toContainText('One test to ask for');
  await panel(page).getByText('See the recall').click();
  await expect(panel(page).getByRole('link', { name: 'NHTSA recall 19V075000' })).toBeVisible();
  // Only the codes leave the description before the customer chooses to submit.
  expect(sent.at(-1)).toMatchObject({ make: 'Ford', model: 'F-150', year: '2013', problem: 'P0720' });
  expect(JSON.stringify(sent)).not.toContain('Bob');
  const axe = await new AxeBuilder({ page }).include('.first-look').analyze();
  expect(axe.violations).toEqual([]);
});

test('a do-not-drive recall is in the warning', async ({ page }) => {
  await page.route('**/api/first-look', (route) => route.fulfill({ json: answer([recall('19V000001', { doNotDrive: true })]) }));
  await fill(page, 'The radio is quiet.');
  await expect(panel(page)).toContainText('should not be driven');
});

for (const [name, status, text] of [['the daily limit', 429, 'You’ve used today’s free lookups.'], ['an outage', 502, 'We couldn’t check official records just now.']] as const) {
  test(`${name} never hides a safety warning`, async ({ page }) => {
    await page.route('**/api/first-look', (route) => route.fulfill({ status, json: {} }));
    await fill(page, 'The brake pedal sinks.');
    await expect(panel(page)).toContainText(text);
    await expect(panel(page)).toContainText('don’t drive it');
  });
}

test('typing asks the server once per machine, not per letter', async ({ page }) => {
  let calls = 0;
  await page.route('**/api/first-look', (route) => { calls += 1; return route.fulfill({ json: answer() }); });
  await fill(page, '');
  await expect(panel(page)).toContainText('Official recalls');
  await page.locator('#description').pressSequentially('It makes a grinding noise on hills', { delay: 40 });
  await page.waitForTimeout(1200);
  expect(calls).toBe(1);
});
