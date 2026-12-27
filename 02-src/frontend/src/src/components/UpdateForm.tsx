import { useId, useState, type FormEvent } from "react";
import { UPDATE_WORDS, updateReport, type ReportUpdates, type TestResult } from "@/services/reports";

interface Props { id: string; reportKey: string; test: number; result?: TestResult; label: string; left: number; onDone: (updates: ReportUpdates) => void }

/** Sends one test result and gets the causes ranked again. With no result picked, the owner describes it instead. */
const UpdateForm = ({ id, reportKey, test, result, label, left, onDone }: Props) => {
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = useId();

  if (!open) return <button className="btn update-open" onClick={() => setOpen(true)}>{result ? "Update my report with this" : "Something else happened"}</button>;

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      onDone(await updateReport(id, reportKey, { test, outcome: result ?? "other", reading }));
      setOpen(false);
      setReading("");
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  return (
    <form className="update" onSubmit={send}>
      <label htmlFor={field}>{result ? <>You picked “{label}”. What did you see or measure? (optional)</> : "What happened?"}</label>
      <textarea id={field} value={reading} rows={3} maxLength={UPDATE_WORDS} required={!result} disabled={busy} onChange={(e) => setReading(e.target.value)} />
      <div className="actions">
        <button className="btn main" disabled={busy}>{busy ? "Working it out…" : "Update my report"}</button>
        <button className="btn" type="button" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <p className="left">This uses 1 of your {left} remaining {left === 1 ? "update" : "updates"}.</p>
      <p className="update-error" role="alert">{error}</p>
    </form>
  );
};

export default UpdateForm;
