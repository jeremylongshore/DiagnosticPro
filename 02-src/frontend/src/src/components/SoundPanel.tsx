import Recorder from "./Recorder";
import { useState } from "react";
import { AudioLines } from "lucide-react";
import { readSound } from "@/lib/sound";

export default function SoundPanel({ summary, change, busy, setBusy }: {
  summary: string; change: (value: string) => void; busy: boolean; setBusy: (value: boolean) => void;
}) {
  const [measuring, setMeasuring] = useState(false);
  const [error, setError] = useState("");
  async function analyze(file: File) {
    setBusy(true);
    setMeasuring(true);
    setError("");
    try {
      change(await readSound(file));
    } catch (e) {
      setError(e instanceof Error && e.name === "Error" ? e.message : "Couldn’t decode this clip. Try MP3 or WAV.");
    } finally {
      setBusy(false);
      setMeasuring(false);
    }
  }
  return <section className="border-l-4 border-primary bg-muted/50 p-4 space-y-3 text-sm">
    <h3 className="flex items-center gap-2 font-semibold"><AudioLines aria-hidden size={20}/> Add a sound (optional)</h3>
    <p>Describe when the sound happens above. Choose 1–30 seconds of audio, up to 5 MB. Record only from a safe spot while parked. Never recreate a fault.</p>
    <p className="text-muted-foreground">Your browser measures the first channel. Only the summary goes to the AI. Background noise can affect it.</p>
    <div role="status">
      {measuring && "Measuring sound…"}
      {error && <p className="text-destructive">{error}</p>}
      {summary && <><p className="font-medium">Included in analysis</p><p>{summary}</p>
        <button type="button" className="underline py-2" onClick={() => change("")}>Remove sound</button></>}
    </div>
    {!summary && <Recorder busy={busy} setBusy={setBusy} analyze={analyze}/>}
    {!summary && <input type="file" accept="audio/*" aria-label="Choose sound clip" disabled={busy}
      className="block w-full file:cursor-pointer file:rounded-md file:border-0 file:bg-primary file:text-primary-foreground file:py-3 file:px-4 file:mr-3"
      onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void analyze(file);
      }}/>}
  </section>;
}
