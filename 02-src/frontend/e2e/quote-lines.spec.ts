import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

const QUOTE = { lines: [{ item: 'DPF filter assembly', amount: 3650 }, { item: 'Labor, DPF', amount: null }, { item: 'Tax', amount: 311.3 }], total: 5033.3 };

async function review(page: Page, attached = true) {
  await page.route('https://js.stripe.com/**', (route) => route.abort());
  await page.route('**/evidence/**', (route) => route.fulfill({ json: { evidence: attached
    ? [{ id: 'ev_w', kind: 'work_order', mime: 'image/jpeg', bytes: 90_000, originalName: 'quote.jpg', status: 'uploaded' }] : [] } }));
  await page.route('**/saveSubmission', (route) => route.fulfill({ json: { submissionId: 'diag_1790000000000_abcdef01', evidenceToken: 'token' } }));
  await page.goto('/equipment/semi-trucks');
  await page.locator('#description').fill('It keeps asking for a regen.');
  await page.locator('#full-name').fill('Test Person');
  await page.locator('#email').fill('test@example.com');
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByTestId('quote-lines')).toBeVisible();
  return page.getByTestId('quote-lines');
}

test('nothing is read until asked, then the customer corrects and confirms the items', async ({ page }) => {
  const panel = await review(page);
  let reads = 0;
  await page.route('**/quote/read', (route) => { reads += 1; return route.fulfill({ json: { quote: QUOTE, unread: 1 } }); });
  await page.route('**/quote', (route) => route.fulfill({ json: { quote: QUOTE } }));
  await expect(panel).toContainText('sends the page to our AI provider now, before you pay');
  expect(reads).toBe(0);

  await panel.getByRole('button', { name: 'Read the items for me' }).click();
  await expect(panel.getByLabel('Item 1', { exact: true })).toHaveValue('DPF filter assembly');
  await expect(panel.getByLabel('Price of item 2')).toHaveValue('');
  await expect(panel).toContainText('couldn’t read one page');

  await expect(panel).toContainText('add up to $3,961.30 of $5,033.30. One item has no price');
  await panel.getByLabel('Price of item 1').fill('6650');
  await expect(panel).toContainText('add up to $6,961.30, but the total is $5,033.30');
  await panel.getByLabel('Price of item 1').fill('5650');
  await panel.getByLabel('Price of item 2').fill('-928');
  await expect(panel).toContainText('add up to the total, $5,033.30');
  await panel.getByLabel('Total on the quote').fill('');
  await expect(panel).toContainText('We have no total to check that against');
  await panel.getByLabel('Total on the quote').fill('5033.30');
  await panel.getByLabel('Price of item 1').fill('3650');

  await panel.getByLabel('Price of item 2').fill('1,0x');
  await panel.getByRole('button', { name: 'These match my quote' }).click();
  await expect(panel.getByRole('alert')).toContainText('isn’t a number');
  await panel.getByLabel('Price of item 2').fill('$1,000');
  await expect(panel).toContainText('add up to $4,961.30, but the total is $5,033.30');
  await panel.getByLabel('Price of item 2').fill('1,072.00');
  await expect(panel).toContainText('add up to the total, $5,033.30');
  expect((await new AxeBuilder({ page }).include('[data-testid=quote-lines]').analyze()).violations.map((v) => v.id)).toEqual([]);

  const saved = page.waitForRequest((r) => r.url().endsWith('/quote'));
  await panel.getByRole('button', { name: 'These match my quote' }).click();
  expect((await saved).postDataJSON()).toEqual({ ...QUOTE, lines: [QUOTE.lines[0], { item: 'Labor, DPF', amount: 1072 }, QUOTE.lines[2]] });
  await expect(panel).toContainText('Your report will judge each of these items');
  await panel.getByRole('button', { name: 'Remove item 3' }).click();
  await expect(panel).toContainText('Confirm the items before you pay');
});

test('items can be typed when there is no page, or when reading fails', async ({ page }) => {
  let panel = await review(page, false);
  await expect(panel.getByRole('button', { name: /Read the items/ })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Type them in' }).click();
  await panel.getByRole('button', { name: 'These match my quote' }).click();
  await expect(panel.getByRole('alert')).toContainText('Add at least one item');

  await page.unrouteAll();
  panel = await review(page);
  await page.route('**/quote/read', (route) => route.fulfill({ status: 429, json: { error: 'We can’t read more quotes right now. Type the items in instead.' } }));
  await panel.getByRole('button', { name: 'Read the items for me' }).click();
  await expect(panel.getByRole('alert')).toContainText('Type the items in instead');
  await expect(panel.getByRole('button', { name: 'Type them in' })).toBeEnabled();
});
