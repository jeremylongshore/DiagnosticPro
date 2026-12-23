import { clearDraft, loadDraft, saveDraft } from "../draft";
import type { FormData } from "@/components/DiagnosticForm";

const formData = { equipmentType: 'marine', make: 'Acme', model: '', problemDescription: 'Overheats',
  fullName: '', email: '', symptoms: ['Overheating'] } as unknown as FormData;
afterEach(() => sessionStorage.clear());

test('a saved draft comes back whole and stays out of shared browser storage', () => {
  saveDraft({ formData, reviewOrder: true });
  expect(loadDraft()).toEqual({ formData, reviewOrder: true });
  expect(localStorage).toHaveLength(0);
  clearDraft();
  expect(loadDraft()).toBeNull();
});

test.each(['not json', '{}', '{"formData":{"make":7}}'])('ignores damaged storage: %s', (raw) => {
  sessionStorage.setItem('diagnosticpro.draft.v1', raw);
  expect(loadDraft()).toBeNull();
});
