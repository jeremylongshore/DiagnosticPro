import { expect, test } from '@playwright/test';

test('starting the form is counted once, and opening it is not', async ({ page }) => {
  await page.route('**/analytics.intentsolutions.io/**', (route) => route.abort());
  await page.addInitScript(() => {
    const events: string[] = [];
    Object.assign(window, { events, umami: { track: (name: string) => events.push(name) } });
  });
  const events = () => page.evaluate(() => (window as unknown as { events: string[] }).events);
  await page.goto('/equipment/automotive');
  await expect(page.locator('#description')).toBeVisible();
  expect(await events()).toEqual([]);
  await page.locator('#description').pressSequentially('Shakes');
  await page.locator('#full-name').fill('Sample');
  expect(await events()).toEqual(['form-start']);
});
