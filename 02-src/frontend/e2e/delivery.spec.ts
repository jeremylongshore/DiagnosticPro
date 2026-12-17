import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

test('footer stays compact and every secondary link is reachable', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('footer');
  await expect(footer).toBeVisible();
  expect(await footer.evaluate(el => el.offsetHeight)).toBeLessThan(300);
  await expect(footer.getByText('Privacy')).toBeVisible();
  await expect(footer.getByText('GitHub')).toBeHidden();
  await footer.getByText('More links').press('Enter');
  await expect(footer.getByText('GitHub')).toBeVisible();
  await expect(footer.locator('a')).toHaveCount(16);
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
  await page.goto('/success?submission_id=local-only');
  await expect(page.getByRole('link', { name: 'Download PDF' })).toHaveAttribute('href', '/download-test.pdf');
  await expect(page.getByRole('link', { name: 'View Report in Browser' })).toHaveAttribute('href', '/view-test.pdf');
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
  await page.getByRole('button', { name: /Play DiagnosticPro walkthrough/ }).click();
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.textTracks[0].cues?.length ?? 0)).toBeGreaterThan(10);
  expect(await player.evaluate((v: HTMLVideoElement) => v.duration)).toBeCloseTo(69, 0);
});
