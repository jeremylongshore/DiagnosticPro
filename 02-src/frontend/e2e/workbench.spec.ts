import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

test('starter questions work with the keyboard and wrap around', async ({ page }) => {
  await page.goto('/');
  const pin = page.getByRole('radio', { name: 'Solenoid' });
  await expect(pin).toBeChecked();
  await pin.press('ArrowRight');
  await expect(page.locator('figcaption')).toContainText('$490');
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.locator('figcaption')).toContainText('$250');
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
