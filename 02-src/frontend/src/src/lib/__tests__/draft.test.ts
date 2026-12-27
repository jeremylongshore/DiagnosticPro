import { clearDraft, loadDraft, saveDraft } from "../draft";
import type { FormData } from "@/components/DiagnosticForm";

const formData = { equipmentType: 'marine', make: 'Acme', model: '', problemDescription: 'Overheats',
  fullName: '', email: '', symptoms: ['Overheating'] } as unknown as FormData;
afterEach(() => sessionStorage.clear());

test('a saved draft comes back whole and stays out of shared browser storage', () => {
  saveDraft({ formData, focus: "diy" });
  expect(loadDraft()).toEqual({ formData, focus: "diy" });
  expect(localStorage).toHaveLength(0);
  clearDraft();
  expect(loadDraft()).toBeNull();
});

test.each([[{ reviewOrder: true }, 'work_order'], [{ reviewOrder: false }, 'diagnosis'], [{ focus: 'nonsense' }, 'diagnosis']])('opens an older draft: %j', (extra, focus) => {
  sessionStorage.setItem('diagnosticpro.draft.v1', JSON.stringify({ formData, ...extra }));
  expect(loadDraft()).toEqual({ formData, focus });
});

test.each(['not json', '{}', '{"formData":{"make":7}}'])('ignores damaged storage: %s', (raw) => {
  sessionStorage.setItem('diagnosticpro.draft.v1', raw);
  expect(loadDraft()).toBeNull();
});
