import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

test('starter questions work with the keyboard and wrap around', async ({ page }) => {
  await page.goto('/');
  const pin = page.getByRole('radio', { name: 'Solenoid' });
  await expect(pin).toBeChecked();
  await pin.press('ArrowRight');
  await expect(page.locator('.starter figcaption')).toContainText('$490');
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.locator('.starter figcaption')).toContainText('$250');
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(pin).toBeChecked();
});

test('mobile navigation preserves equipment, review and edit preserve the draft', async ({ page }) => {
  await page.route('**/saveSubmission', route => route.fulfill({
    json: { submissionId: 'local-only', evidenceToken: 'example' },
  }));
  await page.goto('/equipment/automotive');
  const menu = page.getByRole('button', { name: 'Navigation' });
  await menu.click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await page.locator('#site-links').getByText('Diagnosis').click();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: 'Cars & SUVs' })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#description').fill('Click when starting');
  await page.locator('#full-name').fill('Example User');
  await page.locator('#email').fill('example@example.com');
  await expect(page.getByRole('list', { name: 'Report checklist' }).getByText('provided')).toHaveCount(3);
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Confirm your details' })).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.locator('#description')).toHaveValue('Click when starting');
});

test('sample reports work by keyboard and pricing returns to the same draft', async ({ page }) => {
  await page.goto('/');
  const description = page.locator('#description');
  await description.fill('The motor runs hot');
  await page.getByRole('link', { name: /Explore sample reports/ }).click();
  const panel = page.getByRole('tabpanel');
  await expect(panel).toContainText('P0420');
  await page.getByRole('tab', { name: 'Automotive' }).press('ArrowRight');
  await expect(panel).toContainText('Outboard overheating');
  await page.getByRole('tab', { name: 'HVAC' }).click();
  await panel.locator('summary').click();
  await expect(panel.getByText('$800–$2,800')).toBeVisible();
  await page.getByRole('tab', { name: 'Diesel' }).click();
  await expect(panel).toContainText('particulate filter');
  await page.locator('#pricing button').click();
  await expect(page.locator('#equipment-types')).toBeInViewport();
  await expect(description).toHaveValue('The motor runs hot');
});

test('footer opens the sample section from a different route', async ({ page }) => {
  await page.goto('/terms');
  await page.getByRole('link', { name: 'Sample reports', exact: true }).click();
  await expect(page.getByRole('tablist', { name: 'Sample reports' })).toBeInViewport();
});
