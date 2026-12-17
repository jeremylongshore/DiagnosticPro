import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  busy: boolean;
  setBusy: (value: boolean) => void;
  analyze: (file: File) => Promise<void>;
};

export default function Recorder({busy, setBusy, analyze}: Props) {
  const cancel = useRef<() => void>(() => {});
  const [phase, setPhase] = useState<"idle" | "waiting" | "recording" | "preview">("idle");
  const [preview, setPreview] = useState<{url: string; file: File}>();
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder>();

  useEffect(() => () => cancel.current(), []);

  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return null;

  function discard() {
    cancel.current();
    setPreview(undefined);
    setBusy(false);
    setPhase("idle");
  }

  async function start() {
    setError("");
    setBusy(true);
    setPhase("waiting");
    let cancelled = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    let url = "";
    const release = () => {
      window.clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
    function onHide() {
      if (!cancelled) discard();
    }
    cancel.current = () => {
      cancelled = true;
      release();
      if (url) URL.revokeObjectURL(url);
    };
    const fail = () => {
      if (cancelled) return;
      discard();
      setError("Recording unavailable. Check microphone access or choose an audio file.");
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio: {
        echoCancellation: false, noiseSuppression: false, autoGainControl: false
      }});
      if (cancelled || document.hidden) {
        release();
        if (!cancelled) discard();
        return;
      }
      const current = new MediaRecorder(stream);
      recorder.current = current;
      const chunks: Blob[] = [];
      current.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      current.onerror = fail;
      current.onstop = () => {
        release();
        if (cancelled) return;
        if (!chunks.length) return fail();
        const file = new File(chunks, "recording", { type: current.mimeType });
        url = URL.createObjectURL(file);
        setPreview({url, file});
        setPhase("preview");
      };
      current.start();
      setPhase("recording");
      timer = window.setTimeout(() => {
        if (current.state === "recording") current.stop();
      }, 20000);
      document.addEventListener("visibilitychange", onHide);
      window.addEventListener("pagehide", onHide);
    } catch {
      fail();
    }
  }

  return <div className="space-y-2">
    {phase === "idle" && <Button type="button" variant="outline" disabled={busy} onClick={start}>
      <Mic size={16} className="mr-2"/>Record sound
    </Button>}
    {phase === "waiting" && <p role="status">Waiting for microphone access…</p>}
    {phase === "recording" && <><p role="status">Recording · stops after 20 seconds</p>
      <Button type="button" onClick={() => {
        if (recorder.current?.state === "recording") recorder.current.stop();
      }}>Stop recording</Button></>}
    {preview && <><audio className="w-full" controls src={preview.url} aria-label="Recording preview"/>
      <Button type="button" onClick={() => {
        discard();
        void analyze(preview.file);
      }}>Use recording</Button></>}
    {phase !== "idle" && <button type="button" className="underline p-3" onClick={discard}>Discard</button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
