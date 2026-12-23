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
