import { expect, test } from '@playwright/test';

test.use({ launchOptions: {args: ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']} });
function tone(hz: number) {
  const b = Buffer.alloc(32044);
  b.write('RIFF');
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24);
  b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(32000, 40);
  for (let i = 0; i < 16000; i++) b.writeInt16LE(Math.round(16000 * Math.sin(i * 2 * Math.PI * hz / 16000)), 44 + i*2);
  return { name: 'private.wav', mimeType: 'audio/wav', buffer: b };
}

test('mobile garage and sound survive review edits without submitting recordings', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/saveSubmission', route => route.fulfill({ json: { submissionId: 'diag_test', evidenceToken: 'mock' } }));
  await page.route('**/evidence/**', route => route.fulfill({ json: { evidence: [] } }));
  await page.route('https://js.stripe.com/**', route => route.abort());
  await page.goto('/');
  await page.getByText('Cars & SUVs', {exact:true}).first().click();
  await page.getByText(/My garage/).click();
  await page.getByLabel('Garage nickname').fill('Blue');
  await page.getByText('Save equipment',{exact:true}).click();
  await page.reload();
  await page.getByText(/My garage/).click();
  await page.getByText(/Use Blue/).click();
  await page.locator('#fuelType').click();
  await page.getByRole('option', {name:'Hybrid', exact:true}).click();
  const clip = page.getByLabel('Choose sound clip');
  await clip.setInputFiles(tone(0));
  await expect(page.getByText(/Too quiet/)).toBeVisible();
  await clip.setInputFiles(tone(500));
  await expect(page.getByText(/near 500 Hz/)).toBeVisible();
  await page.locator('#description').fill('Whine at idle');
  await page.locator('#full-name').fill('Test Driver');
  await page.getByPlaceholder('your.email@example.com').fill('driver@example.org');
  const saved = page.waitForRequest('**/saveSubmission');
  await page.getByRole('button',{name:'Review',exact:true}).click();
  const request = await saved;
  expect(request.postDataJSON().payload.equipmentDetails).toContain('Fuel Type: Hybrid');
  await expect(page.locator('stripe-buy-button')).toHaveAttribute('client-reference-id', 'diag_test');
  expect(request.postDataJSON().payload.soundSummary).toContain('500 Hz');
  expect(request.postData()?.length).toBeLessThan(3000);
  expect(request.postData()).not.toContain('private.wav');
  await page.getByRole('button',{name:'Edit',exact:true}).click();
  await expect(page.locator('#description')).toHaveValue('Whine at idle');
  await page.getByText('Remove sound').click();
  await expect(clip).toBeVisible();
});

test.describe('microphone', () => {
  test('preview, discard and measure without submitting', async ({ page }) => {
    await page.goto('/');
    const record = page.getByRole('button', {name:'Record sound'});
    await record.click();
    await expect(page.getByRole('button',{name:'Review', exact:true})).toBeDisabled();
    await page.getByRole('button',{name:'Discard'}).click();
    await record.click();
    const stop = page.getByRole('button',{name:'Stop recording'});
    await expect(stop).toBeVisible();
    await page.waitForTimeout(1700);
    await stop.click();
    await expect(page.getByLabel('Recording preview')).toBeVisible();
    await page.getByRole('button',{name:'Use recording'}).click();
    await expect(page.getByText('Included in analysis')).toBeVisible();
    await expect(page.getByRole('button',{name:'Review', exact:true})).toBeEnabled();
  });
});
