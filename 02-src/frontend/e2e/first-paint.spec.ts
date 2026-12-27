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
  await page.getByRole('button', { name: /Check my shop’s quote/ }).first().click();
  release();
  await ready(page);
  await expect(page.locator('#diagnostic-form')).toBeInViewport();
});

test('a report page recovers when the connection drops while it loads', async ({ page }) => {
  let failures = 0;
  await page.route('**/assets/Report-*.js', (route) => (failures++ === 0 ? route.abort('failed') : route.continue()));
  await page.route('**/analysisStatus', (route) => route.fulfill({ json: { status: 'processing' } }));
  await page.goto('/report/diag_test#key');
  await expect.poll(() => failures, { timeout: 15_000 }).toBeGreaterThan(1);
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  await expect(page.getByText('Loading DiagnosticPro')).toHaveCount(0, { timeout: 15_000 });
});

// The first file is the one nothing else can retry.
const mainFile = /\/assets\/index-[^/]+\.js$/;

test('a shop link recovers when every file is dropped while it opens', async ({ page }) => {
  await page.route('**/reports/shop?*', (route) => route.fulfill({ json: { machine: '2018 Truck', tests: [] } }));
  let loads = 0;
  await page.route('**/report/diag_test/shop', (route) => { loads++; return route.continue(); });
  await page.route('**/assets/**', (route) => (loads < 2 ? route.abort('failed') : route.continue()));
  await page.goto('/report/diag_test/shop#key');
  await ready(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Please run these tests');
  expect(loads).toBe(2);
  expect(new URL(page.url()).pathname).toBe('/report/diag_test/shop');
});

test('a page that still cannot load offers a button and never loops', async ({ page }) => {
  let loads = 0;
  let broken = true;
  await page.route('**/terms/', (route) => { loads++; return route.continue(); });
  await page.route(mainFile, (route) => (broken ? route.abort('failed') : route.continue()));
  await page.goto('/terms/');
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await page.waitForTimeout(2500);
  expect(loads).toBe(2);
  broken = false;
  await retry.click();
  await ready(page);
  await expect(retry).toHaveCount(0);
});

test('a phone that is offline reloads when it is back online', async ({ page, context }) => {
  let broken = true;
  await page.route(mainFile, async (route) => {
    if (!broken) return route.continue();
    await context.setOffline(true);
    return route.abort('internetdisconnected');
  });
  await page.goto('/terms/');
  await expect(page.locator('html[data-failed]')).toBeAttached();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  broken = false;
  await context.setOffline(false);
  await ready(page);
});
