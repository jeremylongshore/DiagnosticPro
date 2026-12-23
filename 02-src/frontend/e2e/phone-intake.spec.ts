import { test, expect, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

/** A 4000 x 3000 noise JPEG: incompressible, so far above the server's 2 MiB limit. */
async function twelveMegapixelPhoto(page: Page) {
  const base64 = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(4000, 3000);
    const context = canvas.getContext('2d')!;
    const tile = context.createImageData(500, 500);
    for (let i = 0; i < tile.data.length; i += 1) tile.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
    const stamp = await createImageBitmap(tile);
    for (let x = 0; x < 4000; x += 500) for (let y = 0; y < 3000; y += 500) context.drawImage(stamp, x, y);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.readAsDataURL(blob);
    });
  });
  return Buffer.from(base64, 'base64');
}

async function toReview(page: Page) {
  await page.locator('#description').fill('Click when starting');
  await page.locator('#full-name').fill('Example User');
  await page.locator('#email').fill('example@example.com');
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Confirm your details' })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.route('https://js.stripe.com/**', (route) => route.abort());
  await page.route('**/saveSubmission', (route) => route.fulfill({ json: { submissionId: 'local-only', evidenceToken: 'mock' } }));
});

test('a 12 megapixel photo is shrunk and uploaded, and payment waits for it', async ({ page }) => {
  let sent = 0;
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/evidence/**', async (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ json: { evidence: [] } });
    sent = route.request().postDataBuffer()!.length;
    await held;
    return route.fulfill({ status: 201, json: { evidence: { id: 'ev_1', kind: 'photo', mime: 'image/jpeg', bytes: 1, status: 'uploaded' } } });
  });
  await page.goto('/equipment/automotive');
  const photo = await twelveMegapixelPhoto(page);
  expect(photo.length).toBeGreaterThan(2 * 1024 * 1024);
  await toReview(page);

  await page.getByTestId('photo-attach-library-input').setInputFiles({ name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: photo });
  await expect.poll(() => sent, { timeout: 15_000 }).toBeGreaterThan(0);
  expect(sent).toBeLessThan(2 * 1024 * 1024);
  await expect(page.getByTestId('pay')).toHaveAttribute('inert', '');
  await expect(page.getByText(/You can pay as soon as/)).toBeVisible();

  release();
  await expect(page.getByTestId('photo-remove-ev_1')).toBeVisible();
  await expect(page.getByTestId('pay')).not.toHaveAttribute('inert');
});

test('a photographed work order goes up as a work order in readable detail', async ({ page }) => {
  let body = Buffer.alloc(0);
  await page.route('**/evidence/**', (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ json: { evidence: [] } });
    body = route.request().postDataBuffer()!;
    return route.fulfill({ status: 201, json: { evidence: { id: 'ev_w', kind: 'work_order', mime: 'image/jpeg', bytes: 900_000, originalName: 'IMG_2.jpg', status: 'uploaded' } } });
  });
  await page.goto('/equipment/automotive');
  const page1 = await twelveMegapixelPhoto(page);
  await toReview(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('document-attach-camera').click();
  await (await chooser).setFiles({ name: 'IMG_2.jpg', mimeType: 'image/jpeg', buffer: page1 });
  await expect(page.getByTestId('document-remove-ev_w')).toBeVisible({ timeout: 15_000 });
  expect(body.includes('work_order')).toBe(true);
  expect(body.length).toBeLessThan(10 * 1024 * 1024);
});

test('a refresh keeps the form, and an unlisted make and model reach the report', async ({ page }) => {
  await page.route('**/evidence/**', (route) => route.fulfill({ json: { evidence: [] } }));
  await page.goto('/equipment/automotive');
  await page.locator('#make').click();
  await page.getByRole('option', { name: 'Other/Custom' }).click();
  await page.getByLabel('What make is it?').fill('Ford Lorry Works');
  await page.locator('#model').fill('Model 9');
  await page.locator('#description').fill('Click when starting');
  await page.reload();
  await expect(page.getByLabel('What make is it?')).toHaveValue('Ford Lorry Works');
  await expect(page.locator('#model')).toHaveValue('Model 9');
  await expect(page.locator('#description')).toHaveValue('Click when starting');
  const saved = page.waitForRequest('**/saveSubmission');
  await toReview(page);
  expect((await saved).postDataJSON().payload).toMatchObject({ make: 'Ford Lorry Works', model: 'Model 9' });
});

test('a draft for one machine does not follow the visitor to another machine page', async ({ page }) => {
  await page.goto('/equipment/automotive');
  await page.locator('#description').fill('Click when starting');
  await page.goto('/equipment/marine');
  await expect(page.locator('#description')).toHaveValue('');
  await page.goto('/equipment/automotive');
  await expect(page.locator('#description')).toHaveValue('Click when starting');
});
