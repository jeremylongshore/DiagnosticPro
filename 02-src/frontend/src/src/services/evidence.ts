/**
 * Evidence service for optional photo, work-order, and document attachments.
 * Mirrors the backend POST /evidence/:submissionId, GET /evidence/:submissionId,
 * DELETE /evidence/:submissionId/:evidenceId routes (02-src/backend/.../index.js).
 *
 * Uploads use FormData (multipart/form-data) -- do NOT set Content-Type
 * manually (the browser must add the boundary).
 */

import { getEnv } from '../lib/env';

const BASE = getEnv('VITE_EDGE_BASE') || getEnv('VITE_API_BASE') || '';

export interface EvidenceItem {
  id: string;
  kind: 'photo' | 'work_order' | 'document' | string;
  mime: string;
  bytes: number;
  sha256?: string;
  status: 'uploaded' | 'ready' | 'needs_ocr' | 'failed' | 'deleted' | string;
  original_name?: string;
  originalName?: string;
  textChars?: number;
  createdAt?: string;
  created_at?: string;
}

export type DocumentKind = 'work_order' | 'document';

export interface ListEvidenceResponse {
  evidence: EvidenceItem[];
}

interface RawApi {
  api: <T>(path: string, init?: RequestInit) => Promise<T>;
}

function authHeaders(evidenceToken = ''): Record<string, string> {
  const headers: Record<string, string> = {};
  let whopToken = '';
  try {
    whopToken = localStorage.getItem('whop_token') || '';
  } catch {
    // ignore localStorage access errors (SSR / private mode); fall through to env-key fallback.
  }
  if (whopToken) {
    headers['x-whop-token'] = whopToken;
  } else {
    const apiKey = getEnv('VITE_API_KEY');
    if (apiKey) headers['x-api-key'] = apiKey;
  }
  if (evidenceToken) headers['x-evidence-token'] = evidenceToken;
  return headers;
}

// The server's own sentence when it sent one; never raw JSON or a status code.
async function failure(res: Response, fallback: string): Promise<Error> {
  if (res.status === 429) return new Error('Too many uploads at once. Wait a minute, then try again.');
  const body = await res.json().catch(() => null);
  return new Error(typeof body?.error === 'string' ? body.error : fallback);
}

async function listEvidenceRaw(submissionId: string, evidenceToken = ''): Promise<ListEvidenceResponse> {
  const res = await fetch(`${BASE}/evidence/${encodeURIComponent(submissionId)}`, {
    method: 'GET',
    headers: { ...authHeaders(evidenceToken) },
    credentials: 'omit'
  });
  if (!res.ok) {
    throw await failure(res, 'Could not load your attachments.');
  }
  return (await res.json()) as ListEvidenceResponse;
}

async function uploadEvidenceRaw(submissionId: string, blob: Blob, filename: string, evidenceToken = ''): Promise<{ evidence: EvidenceItem }> {
  const form = new FormData();
  // The backend's multer is configured with field name 'photo'.
  form.append('photo', blob, filename);
  const res = await fetch(`${BASE}/evidence/${encodeURIComponent(submissionId)}`, {
    method: 'POST',
    headers: { ...authHeaders(evidenceToken) },
    body: form,
    credentials: 'omit'
  });
  if (!res.ok) {
    throw await failure(res, 'The upload did not finish.');
  }
  return (await res.json()) as { evidence: EvidenceItem };
}

async function uploadDocumentRaw(
  submissionId: string,
  blob: Blob,
  filename: string,
  kind: DocumentKind,
  evidenceToken = ''
): Promise<{ evidence: EvidenceItem }> {
  const form = new FormData();
  form.append('document', blob, filename);
  form.append('kind', kind);
  const res = await fetch(`${BASE}/evidence/${encodeURIComponent(submissionId)}/document`, {
    method: 'POST',
    headers: { ...authHeaders(evidenceToken) },
    body: form,
    credentials: 'omit'
  });
  if (!res.ok) {
    throw await failure(res, 'The upload did not finish.');
  }
  return (await res.json()) as { evidence: EvidenceItem };
}

async function deleteEvidenceRaw(submissionId: string, evidenceId: string, evidenceToken = ''): Promise<void> {
  const res = await fetch(`${BASE}/evidence/${encodeURIComponent(submissionId)}/${encodeURIComponent(evidenceId)}`, {
    method: 'DELETE',
    headers: { ...authHeaders(evidenceToken) },
    credentials: 'omit'
  });
  if (!res.ok && res.status !== 204) {
    throw await failure(res, 'Could not remove that file. Try again.');
  }
}

export interface ShopQuote { lines: { item: string; amount: number | null }[]; total: number | null }

async function postQuote<T>(submissionId: string, path: string, body: unknown, evidenceToken: string, fallback: string): Promise<T> {
  const res = await fetch(`${BASE}/evidence/${encodeURIComponent(submissionId)}/${path}`, {
    method: 'POST',
    headers: { ...authHeaders(evidenceToken), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'omit'
  });
  if (res.ok) return (await res.json()) as T;
  const reply = await res.json().catch(() => null);
  throw new Error(typeof reply?.error === 'string' ? reply.error : fallback);
}

/** Read the items off the attached work orders. Nothing is saved until saveQuote. */
export const readQuote = (submissionId: string, evidenceToken: string) =>
  postQuote<{ quote: ShopQuote | null; unread: number }>(submissionId, 'quote/read', {}, evidenceToken, 'We could not read the items. Type them in, or try again.');

/** Keep the items the customer confirmed with their order. */
export const saveQuote = (submissionId: string, quote: ShopQuote, evidenceToken: string) =>
  postQuote<{ quote: ShopQuote | null }>(submissionId, 'quote', quote, evidenceToken, 'We could not save the items. Try again.');

/**
 * Adapter form expected by PhotoAttachPanel: a tiny object so tests can swap
 * the network boundary without touching the component.
 */
export interface EvidenceTransport {
  list: (submissionId: string, evidenceToken?: string) => Promise<ListEvidenceResponse>;
  upload: (submissionId: string, blob: Blob, filename: string, evidenceToken?: string) => Promise<{ evidence: EvidenceItem }>;
  remove: (submissionId: string, evidenceId: string, evidenceToken?: string) => Promise<void>;
}

export interface DocumentEvidenceTransport {
  list: (submissionId: string, evidenceToken?: string) => Promise<ListEvidenceResponse>;
  upload: (submissionId: string, blob: Blob, filename: string, kind: DocumentKind, evidenceToken?: string) => Promise<{ evidence: EvidenceItem }>;
  remove: (submissionId: string, evidenceId: string, evidenceToken?: string) => Promise<void>;
}

export const defaultEvidenceTransport: EvidenceTransport = {
  list: listEvidenceRaw,
  upload: uploadEvidenceRaw,
  remove: deleteEvidenceRaw
};

export const defaultDocumentEvidenceTransport: DocumentEvidenceTransport = {
  list: listEvidenceRaw,
  upload: uploadDocumentRaw,
  remove: deleteEvidenceRaw
};

// Convenience exports — used by tests and components alike. Each takes an
// optional transport (defaults to the raw fetch impl).
export async function listEvidence(
  submissionId: string,
  transport: EvidenceTransport = defaultEvidenceTransport,
  evidenceToken = ''
): Promise<EvidenceItem[]> {
  const r = await transport.list(submissionId, evidenceToken);
  return (r.evidence || []).filter((e) => e.status !== 'deleted' && e.kind === 'photo');
}

export async function listDocumentEvidence(
  submissionId: string,
  transport: DocumentEvidenceTransport = defaultDocumentEvidenceTransport,
  evidenceToken = ''
): Promise<EvidenceItem[]> {
  const r = await transport.list(submissionId, evidenceToken);
  return (r.evidence || []).filter(
    (e) => e.status !== 'deleted' && (e.kind === 'work_order' || e.kind === 'document')
  );
}

export async function uploadEvidence(
  submissionId: string,
  blob: Blob,
  filename: string,
  transport: EvidenceTransport = defaultEvidenceTransport,
  evidenceToken = ''
): Promise<EvidenceItem> {
  const r = await transport.upload(submissionId, blob, filename, evidenceToken);
  return r.evidence;
}

export async function uploadDocument(
  submissionId: string,
  blob: Blob,
  filename: string,
  kind: DocumentKind,
  transport: DocumentEvidenceTransport = defaultDocumentEvidenceTransport,
  evidenceToken = ''
): Promise<EvidenceItem> {
  const r = await transport.upload(submissionId, blob, filename, kind, evidenceToken);
  return r.evidence;
}

export async function deleteEvidence(
  submissionId: string,
  evidenceId: string,
  transport: Pick<EvidenceTransport, 'remove'> = defaultEvidenceTransport,
  evidenceToken = ''
): Promise<void> {
  return transport.remove(submissionId, evidenceId, evidenceToken);
}

// Re-export the raw transport so tests can mock the network layer explicitly.
export type { RawApi };
