/**
 * Reports service - Self-hosted local FS download via the backend API.
 * (Previously routed through GCS signed URLs + Cloud Run; that codepath was
 * retired with the 2026 self-host migration.)
 */

import { getEnv } from '../lib/env';

// Empty means same origin: Caddy proxies the API paths.
const apiBase = () => getEnv('VITE_API_GATEWAY_URL') || getEnv('VITE_API_BASE') || '';

export type FailureStatus = 'failed' | 'refunding' | 'refunded';

const REFUND_TIMING = 'Banks usually take 5 to 10 business days to show it.';

/** What a customer sees when we could not deliver. Failed orders never restart on their own. */
export const FAILURE_COPY: Record<FailureStatus, { title: string; description: string }> = {
  refunding: {
    title: 'We couldn’t finish your report',
    description: `We tried three times and couldn’t complete it. We’re sending your full payment back to your card. You don’t need to do anything. ${REFUND_TIMING}`
  },
  refunded: {
    title: 'We couldn’t finish your report',
    description: `We tried three times and couldn’t complete it. We sent your full payment back to your card. ${REFUND_TIMING}`
  },
  failed: {
    title: 'We couldn’t finish your report',
    description: 'Email support@diagnosticpro.io with your submission ID and we’ll sort it out.'
  }
};

export const isFailure = (status?: string): status is FailureStatus =>
  status !== undefined && Object.prototype.hasOwnProperty.call(FAILURE_COPY, status);

export interface DiagnosticStatus {
  id: string;
  status: 'pending' | 'processing' | 'ready' | FailureStatus;
  createdAt: string;
  updatedAt: string;
}

/** The customer's own link. The key sits after the #, which browsers never send to a server. */
export const reportLink = (id: string, key: string) => `${window.location.origin}/report/${id}#${key}`;

type Outcome = { label: string; means: string };
export type ReportTest = { name: string; why: string; how: string; pass: Outcome; fail: Outcome };

/** The decision behind the report. Null for orders written before it existed. */
export interface ReportPlan {
  headline: string;
  why: string;
  safety: string;
  causes: { name: string; confidence: number | null; why: string }[];
  tests: ReportTest[];
  quote: { item: string; amount: number | null; verdict: 'supported' | 'ask' | 'not_supported'; ask: string }[];
  money: { total: number; supported: number; hold: number } | null;
  message: string;
}

/** Present only when the owner said they would do the repair themselves. */
export interface DiyGuide {
  level: 'good_first_job' | 'needs_experience' | 'use_a_professional';
  levelWhy: string;
  warnings: { key: string; title: string; text: string }[];
  checks: { kind: 'look' | 'photo' | 'codes' | 'recall' | 'records'; name: string; how: string[]; tells: string; title: string; rule: string }[];
  /** The plan's tests in the same order, saying what each shows but not how to do it. */
  tests: (Pick<ReportTest, 'name' | 'why' | 'pass' | 'fail'> & { videos: string })[];
  job: { name: string; summary: string; tools: string[]; parts: string[]; hours: [number, number] | null; lookUp: string[]; videos: string };
}

export type TestResult = 'pass' | 'fail';
/** One recorded result and what it did to the ranking. `test` and `next` count the plan's tests from 0. */
export interface ReportUpdate {
  test: number; outcome: TestResult | 'other'; label: string; reading: string; at: string;
  effect: 'settled' | 'narrowed' | 'no_change' | 'none_fit'; changed: string; causes: ReportPlan['causes']; next: number | null;
  /** False once another cause is on top, so the repair outline no longer applies. */
  sameCause: boolean;
}
export interface ReportUpdates { left: number; list: ReportUpdate[] }
export const UPDATE_WORDS = 500;

export interface Recall {
  id: string; url: string; date: string; component: string; summary: string; remedy: string;
  models: string[]; doNotDrive: boolean; parkOutside: boolean;
}

export interface Bulletin {
  id: number; doc: string; url: string; date: string; type: string; component: string; summary: string; models: string[];
}

export interface ReportContent {
  machine: string;
  problem: string;
  brief: { cause: string; confidence: string; safety: string; next: string };
  plan: ReportPlan | null;
  guide?: DiyGuide | null;
  /** What NHTSA's file said when the report was written. Absent in older orders. */
  recalls?: { summary: string; vin: string; related: string[]; list: Recall[] } | null;
  /** Bulletins about a problem like the reported one, from NHTSA's files. Absent in older orders. */
  bulletins?: { summary: string; list: Bulletin[] } | null;
  shopKey: string | null;
  /** Null or absent when the report has no tests to update from. */
  updates?: ReportUpdates | null;
  sections: Record<string, string | string[]>;
}

export interface FirstLookResult {
  recalls: NonNullable<ReportContent['recalls']>;
  codes: { code: string; meaning: string; verified: boolean }[];
}

/** Free recalls and code meanings. 'limit' once a visitor has used the day's lookups. */
export async function fetchFirstLook(input: Record<string, string>, signal: AbortSignal): Promise<FirstLookResult | 'limit' | null> {
  try {
    const response = await fetch(`${apiBase()}/api/first-look`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal,
    });
    if (response.status === 429) return 'limit';
    const result = response.ok ? await response.json() : null;
    return result?.recalls && Array.isArray(result.codes) ? result : null;
  } catch {
    return null;
  }
}

/** The report itself, or null when only the PDF can be offered. */
export async function fetchReport(id: string, key: string): Promise<ReportContent | null> {
  try {
    const response = await privateGet('/reports/content', id, key);
    const report = response.ok ? await response.json() : null;
    return report?.sections ? report : null;
  } catch {
    return null;
  }
}

export interface ShopContent { machine: string; tests: { name: string; how: string }[] }

export const shopLink = (id: string, key: string) => `${window.location.origin}/report/${id}/shop#${key}`;

/** Turn the shop's link on or off. Returns its key, or null when it is off. */
export async function setShopLink(id: string, key: string, on: boolean): Promise<string | null> {
  const response = await fetch(`${apiBase()}/reports/shop-link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-report-key': key },
    body: JSON.stringify({ submissionId: id, on })
  });
  if (!response.ok) throw new Error('That did not work. Try again in a minute.');
  return (await response.json()).shopKey;
}

/** Enter a test result and get the causes ranked again. A failure is never counted. */
export async function updateReport(id: string, key: string, result: Pick<ReportUpdate, 'test' | 'outcome' | 'reading'>): Promise<ReportUpdates> {
  const response = await fetch(`${apiBase()}/reports/update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-report-key': key },
    body: JSON.stringify({ submissionId: id, ...result })
  }).catch(() => { throw new Error('The connection dropped. Reload this page to see if your update went through.'); });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.list) throw new Error(body?.error || 'That did not work. Reload this page before you try again.');
  return body;
}

/** What the shop sees, 'off' when the owner closed the link, or null on a bad connection. */
export async function fetchShop(id: string, key: string): Promise<ShopContent | 'off' | null> {
  try {
    const response = await fetch(`${apiBase()}/reports/shop?submissionId=${encodeURIComponent(id)}`, { headers: { 'x-shop-key': key } });
    if (response.status === 403 || response.status === 404) return 'off';
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/** Trade the report key for PDF URLs that work for an hour. */
export const fetchPdfUrls = (id: string, key: string) => privateGet('/reports/signed-url', id, key);

async function privateGet(path: string, id: string, key: string): Promise<Response> {
  const apiKey = getEnv('VITE_API_KEY');
  return fetch(`${apiBase()}${path}?submissionId=${encodeURIComponent(id)}`, {
    headers: { 'x-report-key': key, ...(apiKey && { 'x-api-key': apiKey }) }
  });
}

export async function downloadReport(id: string, key: string): Promise<void> {
  const response = await fetchPdfUrls(id, key);
  if (response.status === 403) {
    throw new Error('This link is not complete or has been replaced. Email support@diagnosticpro.io for a new one.');
  }
  if (!response.ok) throw new Error('We could not open the report. Try again in a minute.');
  window.location.href = (await response.json()).downloadUrl;
}

/**
 * Get diagnostic status for polling via the backend API.
 */
export async function getDiagnosticStatus(diagnosticId: string): Promise<{ data: DiagnosticStatus | null; status: number; error?: string }> {
  try {
      const response = await fetch(`${apiBase()}/analysisStatus`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submissionId: diagnosticId })
    });

    if (!response.ok) {
      return { data: null, status: response.status, error: 'Submission not found' };
    }

    const result = await response.json();
    const rawStatus = result.status || 'pending';
    const normalizedStatus = rawStatus === 'completed' ? 'ready' : rawStatus;

    return {
      data: {
        id: diagnosticId,
        status: normalizedStatus as DiagnosticStatus['status'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      },
      status: 200
    };
  } catch (error) {
    console.error('Error getting diagnostic status from API:', error);
    return {
      data: null,
      status: 500,
      error: `Failed to get diagnostic status: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
}

/**
 * Poll diagnostic status until ready or failed
 */
export async function pollDiagnosticStatus(
  diagnosticId: string,
  onUpdate?: (status: DiagnosticStatus) => void,
  maxAttempts: number = 60,
  intervalMs: number = 5000
): Promise<DiagnosticStatus | null> {
  let attempts = 0;

  while (attempts < maxAttempts) {
    try {
      const response = await getDiagnosticStatus(diagnosticId);

      if (response.data) {
        onUpdate?.(response.data);

        if (response.data.status === 'ready' || isFailure(response.data.status)) {
          return response.data;
        }
      }

      await new Promise(resolve => setTimeout(resolve, intervalMs));
      attempts++;
    } catch (error) {
      console.error('Error polling diagnostic status:', error);
      attempts++;
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    }
  }

  return null;
}
