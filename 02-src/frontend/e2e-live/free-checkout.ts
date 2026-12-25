import { expect, type Page } from '@playwright/test';

/** Finish a 100%-off Stripe checkout. Never enters a card. */
export async function completeFreeCheckout(page: Page, checkoutUrl: string, email: string) {
  await page.goto(checkoutUrl, { waitUntil: 'domcontentloaded' });
  // Stripe draws the form late, sometimes in a frame whose name changes.
  const emailSelector = 'input[autocomplete="email"]:visible, #email:visible';
  const findForm = async () => {
    for (const frame of page.frames()) {
      if (/^https:\/\/(js|checkout)\.stripe\.com\//.test(frame.url()) && await frame.locator(emailSelector).count()) return frame;
    }
  };
  await expect.poll(async () => Boolean(await findForm()), { timeout: 60_000 }).toBe(true);
  const form = (await findForm())!;
  if (await form.locator('input[autocomplete="cc-number"]:visible, #cardNumber:visible').count()) {
    throw new Error('This checkout asks for a card, so the coupon did not make it free. Stopping before any charge.');
  }
  await form.locator(emailSelector).first().fill(email);
  await form.locator('[data-testid="payment-form-submit-button"]:visible, [data-testid="hosted-payment-submit-button"]:visible').first().click();
  await page.waitForURL(/\/success\?session_id=cs_/, { timeout: 90_000 });
}
