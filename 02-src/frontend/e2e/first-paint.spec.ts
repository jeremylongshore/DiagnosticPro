import { test, expect, type Page } from '@playwright/test';

// Holds back the app's code, as a slow phone would.
async function holdApp(page: Page) {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/assets/*.js', async (route) => { await held; await route.continue(); });
  return release;
}
const ready = (page: Page) => expect(page.locator('html[data-app=ready]')).toBeAttached({ timeout: 15_000 });

test.beforeEach(({ page }) => page.route('**/analytics.intentsolutions.io/**', (route) => route.abort()));

for (const path of ['/', '/equipment/marine/', '/about/', '/shops/', '/terms/', '/privacy/', '/acceptable-use/']) {
  test(`${path} keeps its ready-made page while the app loads`, async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { sawLoading: boolean; sawEmpty: boolean };
      new MutationObserver(() => {
        const root = document.getElementById('root');
        if (/Loading DiagnosticPro/.test(root?.textContent ?? '')) w.sawLoading = true;
        if (document.readyState === 'complete' && !root?.querySelector('h1')) w.sawEmpty = true;
      }).observe(document, { childList: true, subtree: true });
    });
    const release = await holdApp(page);
    await page.goto(path, { waitUntil: 'commit' });
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    const before = await heading.innerText();
    release();
    await ready(page);
    expect(await heading.innerText()).toBe(before);
    expect(await page.evaluate(() => ['sawLoading', 'sawEmpty'].filter((k) => k in window))).toEqual([]);
  });
}

test('a button tapped before the app is ready still works', async ({ page }) => {
  const release = await holdApp(page);
  await page.goto('/', { waitUntil: 'commit' });
  await page.getByRole('button', { name: /Review a work order/ }).first().click();
  release();
  await ready(page);
  await expect(page.locator('#diagnostic-form')).toBeInViewport();
});

test('a report page recovers when the connection drops while it loads', async ({ page }) => {
  let failures = 0;
  await page.route('**/assets/Report-*.js', (route) => (failures++ === 0 ? route.abort('failed') : route.continue()));
  await page.route('**/analysisStatus', (route) => route.fulfill({ json: { status: 'processing' } }));
  await page.goto('/report/diag_test#key');
  await expect.poll(() => failures).toBeGreaterThan(1);
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  await expect(page.getByText('Loading DiagnosticPro')).toHaveCount(0, { timeout: 15_000 });
});
