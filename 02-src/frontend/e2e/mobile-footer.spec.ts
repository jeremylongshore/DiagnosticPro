import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

test('phone footer fits above the screen edge with navigation out of the way', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('.garage-footer');
  await expect(footer).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 676 });
    // Resizing can reflow text and change the document height after the first scroll.
    // Re-align the footer after layout settles while retaining the visibility requirement.
    await expect(async () => {
      await footer.evaluate(el => el.scrollIntoView({ block: 'end', behavior: 'instant' }));
      await expect(footer).toBeInViewport({ ratio: 0.99, timeout: 500 });
    }).toPass({ timeout: 5000 });
    await expect(page.locator('header').first()).not.toBeInViewport();
    expect(await footer.evaluate(el => el.offsetHeight)).toBeLessThan(310);
    await expect(footer.getByRole('link', {name:'Privacy'})).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await footer.locator('summary').click();
  await expect(footer.getByRole('link', {name:'Our team'})).toBeVisible();
  await footer.getByRole('link', {name:'Back to top'}).click();
  await expect(page.getByRole('button', {name:'Navigation'})).toBeInViewport();
});
