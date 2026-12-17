import { test, expect } from '@playwright/test';

test('service sheet prints local answers and keeps customer data out of the QR link', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', req => { if (req.method() === 'POST') posts.push(req.url()); });
  await page.goto('/shops?source=counter');
  await expect(page).toHaveTitle(/Free printable/);
  const vehicle = page.getByLabel('Vehicle or equipment');
  await vehicle.fill('Blue work truck');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('paragraph').filter({hasText:'Blue work truck'})).toBeVisible();
  await expect(page.getByRole('img', {name:/QR code/})).toHaveAttribute('src','/shop-intake.png');
  await expect(page.getByText('Discuss a shop pilot')).toBeHidden();
  await page.emulateMedia({media:'screen'});
  await page.getByRole('button', {name:'Clear answers'}).click();
  await expect(vehicle).toHaveValue('');
  expect(posts.filter(url => url.includes('/saveSubmission'))).toEqual([]);
});

test('direct counter link has worksheet HTML before JavaScript loads', async ({ request }) => {
  const response = await request.get('/shops/?source=counter');
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain('Tell the shop what changed');
  expect(html).toContain('href="https://diagnosticpro.io/shops"');
  expect(html).toContain('shop-intake.png');
});
