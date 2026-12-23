import { useEffect, useRef, useState } from "react";
import type { EvidenceItem } from "@/services/evidence";

export interface QueuedFile<K> {
  id: number;
  file: File;
  kind: K;
  error?: string;
}

/**
 * Uploads files one at a time as soon as they are added. A file that fails
 * stays in the queue with its reason until it is retried or removed. `busy`
 * is true only while something is still on its way to the server.
 */
export function useUploadQueue<K>(
  upload: (file: File, kind: K) => Promise<EvidenceItem>,
  onUploaded: (item: EvidenceItem) => void,
  onBusyChange?: (busy: boolean) => void,
) {
  const [queue, setQueue] = useState<QueuedFile<K>[]>([]);
  const nextId = useRef(0);
  const chain = useRef(Promise.resolve());
  const busy = queue.some((entry) => !entry.error);

  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);

  const remove = (id: number) => setQueue((q) => q.filter((entry) => entry.id !== id));

  function send(entry: QueuedFile<K>) {
    chain.current = chain.current.then(async () => {
      try {
        onUploaded(await upload(entry.file, entry.kind));
        remove(entry.id);
      } catch (error) {
        const reason = error instanceof TypeError || !(error instanceof Error)
          ? "The connection dropped."
          : error.message;
        setQueue((q) => q.map((e) => (e.id === entry.id ? { ...e, error: reason } : e)));
      }
    });
  }

  return {
    queue,
    busy,
    remove,
    add(files: File[], kind: K) {
      const entries = files.map((file) => ({ id: nextId.current++, file, kind }));
      setQueue((q) => [...q, ...entries]);
      entries.forEach(send);
    },
    retry(entry: QueuedFile<K>) {
      setQueue((q) => q.map((e) => (e.id === entry.id ? { ...e, error: undefined } : e)));
      send(entry);
    },
  };
}
