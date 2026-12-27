import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: 'reduce' } });

test('parts work with the keyboard and wrap around', async ({ page }) => {
  await page.goto('/');
  const caption = page.locator('.explorer figcaption');
  await page.getByRole('radio', { name: 'Solenoid' }).press('Space');
  await expect(caption).toContainText('voltage drop');
  await page.keyboard.press('ArrowRight');
  await expect(caption).toContainText('current draw');
  await page.getByRole('button', { name: 'Next part' }).click();
  await expect(caption).toContainText('ring gear');
  await page.getByRole('button', { name: 'Next part' }).click();
  await expect(page.getByRole('radio', { name: 'Solenoid' })).toBeChecked();
});

test('a picked problem fills the form and never replaces the customer’s words', async ({ page }) => {
  await page.goto('/equipment/marine');
  await page.getByRole('radio', { name: 'Propeller' }).press('Space');
  await expect(page.locator('#description')).toHaveValue('');
  const use = page.getByRole('button', { name: /That’s my problem/ });
  await use.click();
  await expect(page.locator('#diagnostic-form')).toBeFocused();
  const picked = 'The engine revs up, but the boat doesn’t speed up.';
  await expect(page.locator('#description')).toHaveValue(picked);
  await page.locator('#description').fill(`It started in June. ${picked}`);
  await page.getByRole('radio', { name: 'Cooling water intake' }).press('Space');
  await use.click();
  await expect(page.locator('#description')).toHaveValue('It started in June.\nThe overheat alarm goes off at cruising speed.');
  const preview = page.locator('.report-preview:visible');
  await expect(preview).toContainText('Marine');
  await expect(preview).toContainText('It started in June.');
  await expect(preview).toContainText('Our AI writes these after you pay');
});

test('the starter comes apart once, and stays still with reduced motion', async ({ page }) => {
  const cutouts: string[] = [];
  page.on('request', (request) => { if (request.url().includes('starter-parts')) cutouts.push(request.url()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('html[data-app=ready]')).toBeAttached();
  await page.waitForTimeout(500);
  expect(cutouts).toEqual([]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await expect(page.locator('.piece')).toHaveCount(7);
  await expect(page.locator('.piece')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByRole('img', { name: /starter motor/ })).toHaveCSS('opacity', '1');
});

for (const path of ['/', '/equipment/marine', '/equipment/semi-trucks', '/equipment/hvac']) {
  test(`${path} has no automated accessibility violations with a part picked`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole('radio').first().press('Space');
    await expect(page.locator('.lifted')).toBeAttached();
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target)}`)).toEqual([]);
  });
}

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

test('sample reports work by keyboard and pricing returns to the same draft', async ({ page }) => {
  await page.goto('/');
  const description = page.locator('#description');
  await description.fill('The motor runs hot');
  await page.getByRole('link', { name: /Explore sample reports/ }).click();
  const panel = page.getByRole('tabpanel');
  await expect(panel).toContainText('particulate filter');
  await page.getByRole('tab', { name: 'Semi' }).press('ArrowRight');
  await expect(panel).toContainText('$9,350');
  await page.getByRole('tab', { name: 'Home AC' }).click();
  await expect(panel.getByRole('link', { name: 'Open the full report' })).toHaveAttribute('href', '/sample/hvac');
  await page.locator('#pricing button').click();
  await expect(page.locator('#equipment-types')).toBeInViewport();
  await expect(description).toHaveValue('The motor runs hot');
});

test('footer opens the sample section from a different route', async ({ page }) => {
  await page.goto('/terms');
  await page.getByRole('link', { name: 'Sample reports', exact: true }).click();
  await expect(page.getByRole('tablist', { name: 'Sample reports' })).toBeInViewport();
});

test('phone users can choose a second opinion and review a recommendation without symptoms', async ({ page }) => {
  await page.route('**/saveSubmission', route => route.fulfill({
    json: { submissionId: 'local-only', evidenceToken: 'mock' },
  }));
  await page.route('**/evidence/**', route => route.fulfill({ json: { evidence: [] } }));
  await page.route('https://js.stripe.com/**', route => route.abort());
  await page.goto('/equipment/automotive');
  const bench = page.locator('.workbench');
  const problem = bench.getByRole('button', { name: /Just tell me what’s wrong/ });
  const order = bench.getByRole('button', { name: /Check my shop’s quote/ });
  await expect(bench.getByRole('button', { name: /fixing it myself/ })).toBeInViewport();
  await expect(order).toBeInViewport();
  await order.click();
  await expect(page.getByRole('heading', { name: 'Get a second opinion', exact: true })).toBeInViewport();
  await page.locator('#shop-recommendation').fill('Replace the starter');
  await page.locator('#quote-amount').fill('740');
  await page.getByLabel('Shop Labor Rate per Hour (optional)').fill('165');
  await problem.click();
  await expect(page.locator('#description')).toHaveAttribute('placeholder', /Describe the problem/);
  await order.click();
  await expect(page.locator('#quote-amount')).toHaveValue('740');
  await page.locator('#full-name').fill('Example User');
  await page.locator('#email').fill('example@example.com');
  const saved = page.waitForRequest('**/saveSubmission');
  await page.getByRole('button', { name:'Review', exact:true }).click();
  expect((await saved).postDataJSON().payload).toMatchObject({
    reportFocus:'work_order', shopQuoteAmount:'740', shopLaborRate:'165', problemDescription:'Replace the starter',
  });
  await expect(page.getByTestId('document-attach-work-order')).toBeVisible();
  await page.getByRole('button', { name:'Edit', exact:true }).click();
  await expect(page.locator('#shop-recommendation')).toHaveValue('Replace the starter');
});

test('someone fixing it themselves is asked about experience and tools, and pays for a guide', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/saveSubmission', route => route.fulfill({ json: { submissionId: 'local-only', evidenceToken: 'mock' } }));
  await page.route('**/evidence/**', route => route.fulfill({ json: { evidence: [] } }));
  await page.route('https://js.stripe.com/**', route => route.abort());
  await page.goto('/equipment/automotive');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/door-390.png` });
  await page.locator('.workbench').getByRole('button', { name: /fixing it myself/ }).click();
  await expect(page.getByRole('heading', { name: 'Fix it yourself', exact: true })).toBeInViewport();
  await expect(page.locator('#quote-amount')).toHaveCount(0);
  await page.locator('#description').fill('Grinds when starting');
  await page.locator('#diy-experience').click();
  await page.getByRole('option', { name: 'First time' }).click();
  await page.locator('#diy-tools').fill('Socket set');
  await page.reload();
  await expect(page.locator('#diy-tools')).toHaveValue('Socket set');
  await page.locator('#full-name').fill('Example User');
  await page.locator('#email').fill('example@example.com');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/diy-form-390.png`, fullPage: true });
  const saved = page.waitForRequest('**/saveSubmission');
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  expect((await saved).postDataJSON().payload).toMatchObject({ reportFocus: 'diy', diyExperience: 'First time', diyTools: 'Socket set' });
  await expect(page.getByRole('heading', { name: 'Do-it-yourself report' })).toBeVisible();
  await expect(page.getByText('Your free shop conversation starter')).toHaveCount(0);
});

test('a bad email address is refused beside the field, in view on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.equipment-choice').first().click();
  await page.locator('#description').fill('Grinds when starting');
  await page.locator('#full-name').fill('Test Person');
  await page.locator('#email').fill('not-an-email');
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.locator('#email-problem')).toBeInViewport();
  await expect(page.locator('#email')).toBeFocused();
});

test('no pay button appears while reports cannot be written', async ({ page }) => {
  await page.route('**/saveSubmission', (route) => route.fulfill({ status: 503, json: { code: 'REPORTS_PAUSED' } }));
  await page.goto('/');
  await page.locator('.equipment-choice').first().click();
  await page.locator('#description').fill('Grinds when starting');
  await page.locator('#full-name').fill('Test Person');
  await page.locator('#email').fill('test@example.com');
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByText("we've paused payment").first()).toBeVisible();
  await expect(page.locator('stripe-buy-button')).toHaveCount(0);
});
