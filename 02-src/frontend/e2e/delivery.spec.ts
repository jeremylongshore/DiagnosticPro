import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: 'reduce' } });

test.beforeEach(({ page }) => page.route('**/checkout/session?*', route => route.fulfill({
  json: { submissionId: 'diag_test', reportKey: 'key_test' }
})));

test('footer stays compact and every secondary link is reachable', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('footer');
  await expect(footer).toBeVisible();
  expect(await footer.evaluate(el => el.offsetHeight)).toBeLessThan(300);
  await expect(footer.getByText('Privacy')).toBeVisible();
  await expect(footer.getByText('GitHub')).toBeHidden();
  await footer.getByText('More links').press('Enter');
  await expect(footer.getByText('GitHub')).toBeVisible();
  await expect(footer.getByRole('link', { name: 'Car repair questions' })).toHaveAttribute('href', '/questions/');
  await expect(footer.locator('a')).toHaveCount(17);
  await footer.getByText('How it works').click();
  await expect(page.locator('#how-it-works')).toBeInViewport();
});

test('missing checkout references never announce a successful payment', async ({ page }) => {
  await page.goto('/success');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('couldn’t open');
  await expect(page.getByText('Payment Successful!')).toHaveCount(0);
});

test('a completed report offers a manual download and a browser copy', async ({ page }) => {
  await page.route('**/reports/signed-url?*', route => route.fulfill({
    json: { downloadUrl: '/download-test.pdf', viewUrl: '/view-test.pdf' }
  }));
  await page.route('**/download-test.pdf', route => route.fulfill({
    headers: { 'Content-Disposition': 'attachment; filename=sample.pdf' }, body: 'fixture'
  }));
  await page.goto('/success?session_id=cs_test_1');
  await expect(page.getByRole('link', { name: 'Download PDF' })).toHaveAttribute('href', '/download-test.pdf');
  await expect(page.getByRole('link', { name: 'View Report in Browser' })).toHaveAttribute('href', '/view-test.pdf');
});

for (const [status, text] of [
  ['refunding', 'sending your full payment back'],
  ['refunded', 'sent your full payment back'],
  ['failed', 'Email support@diagnosticpro.io'],
]) {
  test(`a ${status} order says so on both report pages instead of waiting`, async ({ page }) => {
    let polls = 0;
    await page.route('**/reports/signed-url?*', route => {
      polls += 1;
      return route.fulfill({ status: 400, json: { error: 'Report not ready yet', status } });
    });
    await page.route('**/analysisStatus', route => route.fulfill({ json: { status } }));
    await page.goto('/success?session_id=cs_test_1');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('We couldn’t finish your report');
    await expect(page.getByText(text)).toBeVisible();
    await expect(page.getByText('diag_test')).toBeVisible();
    await page.waitForTimeout(3500);
    expect(polls).toBe(1);
    await page.goto('/report/diag_test');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('We couldn’t finish your report');
    await expect(page.getByText(text)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download Report' })).toHaveCount(0);
  });
}

test('a report opens with its private link and explains itself without the key', async ({ page }) => {
  let sentKey: string | undefined;
  await page.route('**/analysisStatus', route => route.fulfill({ json: { status: 'ready' } }));
  await page.route('**/reports/signed-url?*', route => {
    sentKey = route.request().headers()['x-report-key'];
    return route.fulfill({ json: { downloadUrl: '/download-test.pdf', viewUrl: '/view-test.pdf' } });
  });
  await page.route('**/download-test.pdf', route => route.fulfill({
    headers: { 'Content-Disposition': 'attachment; filename=sample.pdf' }, body: 'fixture'
  }));
  // The page downloads by itself; let that finish before leaving it.
  const automatic = page.waitForEvent('download');
  await page.goto('/success?session_id=cs_test_1');
  await automatic;
  const link = await page.getByRole('link', { name: 'Your private report link' }).getAttribute('href');
  expect(link).toMatch(/\/report\/diag_test#key_test$/);
  sentKey = undefined;
  await page.goto(link!);
  await page.getByRole('button', { name: 'Download Report' }).click();
  await expect.poll(() => sentKey).toBe('key_test');
  await page.goto('about:blank');
  await page.goto('/report/diag_test');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Open your full report link');
  await expect(page.getByRole('button', { name: 'Download Report' })).toHaveCount(0);
});

test('a report still being written shows no attempt counter', async ({ page }) => {
  await page.route('**/reports/signed-url?*', route => route.fulfill({
    status: 400, json: { error: 'Report not ready yet', status: 'processing' }
  }));
  await page.goto('/success?session_id=cs_test_1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Writing your report');
  await expect(page.getByText(/attempt/i)).toHaveCount(0);
});

test('walkthrough waits for a click and plays with English captions', async ({ page }) => {
  const downloads: string[] = [];
  page.on('request', req => {
    if (/tour\.(mp4|webm)$/.test(req.url())) downloads.push(req.url());
  });
  await page.goto('/');
  await page.getByRole('link', { name: /Watch how it works/ }).click();
  const player = page.locator('#walkthrough video');
  await expect(player).toBeInViewport();
  expect(downloads).toHaveLength(0);
  await page.getByRole('button', { name: /DiagnosticPro walkthrough/ }).click();
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.textTracks[0].cues?.length ?? 0)).toBeGreaterThan(10);
  expect(await player.evaluate((v: HTMLVideoElement) => v.duration)).toBeCloseTo(69, 0);
});
