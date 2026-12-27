import type { FormData } from "@/components/DiagnosticForm";

// The unfinished form, kept in this tab only so a refresh or a phone reclaiming
// memory does not lose it. sessionStorage, not localStorage: it holds contact
// details, and the next person on a shared computer must not see them.
const KEY = "diagnosticpro.draft.v1";

/** What the customer came for. It decides the questions we ask and the report we write. */
export type Focus = "diy" | "work_order" | "diagnosis";

export interface Draft {
  formData: FormData;
  focus: Focus;
}

export function loadDraft(): Draft | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(KEY) || "null");
    const data = draft?.formData;
    const usable = data && ["equipmentType", "make", "model", "problemDescription", "fullName", "email"]
      .every((field) => typeof data[field] === "string") && Array.isArray(data.symptoms);
    if (!usable) return null;
    // Drafts from before do-it-yourself reports hold reviewOrder instead.
    const focus = ["diy", "work_order", "diagnosis"].includes(draft.focus) ? draft.focus : draft.reviewOrder === true ? "work_order" : "diagnosis";
    return { formData: data, focus };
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
