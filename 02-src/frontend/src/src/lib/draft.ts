import type { FormData } from "@/components/DiagnosticForm";

// The unfinished form, kept in this tab only so a refresh or a phone reclaiming
// memory does not lose it. sessionStorage, not localStorage: it holds contact
// details, and the next person on a shared computer must not see them.
const KEY = "diagnosticpro.draft.v1";

export interface Draft {
  formData: FormData;
  reviewOrder: boolean;
}

export function loadDraft(): Draft | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(KEY) || "null");
    const data = draft?.formData;
    const usable = data && ["equipmentType", "make", "model", "problemDescription", "fullName", "email"]
      .every((field) => typeof data[field] === "string") && Array.isArray(data.symptoms);
    return usable ? { formData: data, reviewOrder: draft.reviewOrder === true } : null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Private mode or full storage: the form still works, it just isn't kept.
  }
}

export function clearDraft(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
