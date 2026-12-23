import type { APIRequestContext } from '@playwright/test';

/** What the success page does: the paid session buys the key that opens the report. */
export async function getSignedUrls(request: APIRequestContext, submissionId: string, reportKey: string) {
  return request.get(`/reports/signed-url?submissionId=${encodeURIComponent(submissionId)}`, {
    headers: { 'x-report-key': reportKey },
  });
}

export async function reportKeyFor(request: APIRequestContext, checkoutSessionId: string): Promise<string> {
  const res = await request.get(`/checkout/session?id=${encodeURIComponent(checkoutSessionId)}`);
  return (await res.json()).reportKey ?? '';
}
