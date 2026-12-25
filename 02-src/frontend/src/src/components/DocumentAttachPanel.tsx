import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, ClipboardList, FileText, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import QuoteLines from "@/components/QuoteLines";
import UploadFailure from "@/components/UploadFailure";
import { useUploadQueue } from "@/hooks/useUploadQueue";
import { isPhoto, preparePhoto } from "@/lib/imageCompress";
import {
  defaultDocumentEvidenceTransport,
  deleteEvidence,
  listDocumentEvidence,
  uploadDocument,
  type DocumentEvidenceTransport,
  type DocumentKind,
  type EvidenceItem
} from "@/services/evidence";

const MAX_DOCUMENTS = 5;
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
// Small print has to survive, so pages keep far more detail than photos do.
const PAGE_LONG_EDGE = 2400;
const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";
const DOCUMENT_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/csv",
  "application/json"
];
const DOCUMENT_EXTENSIONS = [".pdf", ".docx", ".txt", ".csv", ".json"];
const ACCEPT = [PHOTO_ACCEPT, ...DOCUMENT_EXTENSIONS, ...DOCUMENT_TYPES].join(",");

export interface DocumentAttachPanelProps {
  submissionId: string;
  evidenceToken: string;
  transport?: DocumentEvidenceTransport;
  onBusyChange?: (busy: boolean) => void;
}

const kindLabel = (kind: string) => (kind === "work_order" ? "Work order" : "Document");

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function prepareDocument(file: File): Promise<Blob> {
  if (isPhoto(file)) return preparePhoto(file, { maxLongEdge: PAGE_LONG_EDGE, maxBytes: MAX_DOCUMENT_BYTES });
  const known = DOCUMENT_TYPES.includes(file.type.toLowerCase())
    || DOCUMENT_EXTENSIONS.some((extension) => file.name.toLowerCase().endsWith(extension));
  if (!known) throw new Error("Use a photo, PDF, DOCX, TXT, CSV or JSON file.");
  if (!file.size) throw new Error("That file is empty.");
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error("Files must be 10 MB or smaller.");
  return file;
}

function statusLabel(item: EvidenceItem): string {
  if (item.mime.startsWith("image/")) return item.kind === "work_order" ? "Attached" : "Attached. We read it when we write your report";
  if (item.status === "ready") return "Attached and readable";
  if (item.status === "needs_ocr") return "Scanned file we can't read. Take a photo of it instead";
  if (item.status === "failed") return "Could not be read";
  return "Attached";
}

export const DocumentAttachPanel = ({
  submissionId,
  evidenceToken,
  transport = defaultDocumentEvidenceTransport,
  onBusyChange
}: DocumentAttachPanelProps) => {
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const kind = useRef<DocumentKind>("document");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const { queue, add, retry, remove } = useUploadQueue<DocumentKind>(
    async (file, fileKind) => uploadDocument(
      submissionId, await prepareDocument(file), file.name || "work-order.jpg", fileKind, transport, evidenceToken),
    (item) => setItems((all) => [...all, item]),
    onBusyChange,
  );

  useEffect(() => {
    let cancelled = false;
    listDocumentEvidence(submissionId, transport, evidenceToken)
      .then((list) => { if (!cancelled) setItems(list); })
      .catch((err: Error) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [submissionId, transport, evidenceToken]);

  const capacity = MAX_DOCUMENTS - items.length - queue.length;

  function open(input: HTMLInputElement | null, nextKind: DocumentKind) {
    kind.current = nextKind;
    input?.click();
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = ""; // so the same file can be chosen again
    setError(files.length > capacity ? `Up to ${MAX_DOCUMENTS} files. The extra ones were left out.` : null);
    add(files.slice(0, capacity), kind.current);
  }

  async function removeUploaded(id: string) {
    setError(null);
    try {
      await deleteEvidence(submissionId, id, transport, evidenceToken);
      setItems((all) => all.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove that file. Try again.");
    }
  }

  return (
    <div className="rounded-lg border border-border bg-card p-5 space-y-4" data-testid="document-attach-panel">
      <div>
        <h3 className="font-semibold text-base flex items-center gap-2">
          <ClipboardList className="h-4 w-4" aria-hidden /> Work order or estimate (optional)
        </h3>
        <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
          Photograph the page flat and in good light, one photo per page, or attach a file. Cover names and phone
          numbers you don't want read. Up to {MAX_DOCUMENTS}.
        </p>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex items-center gap-2 flex-wrap">
        <Button type="button" variant="outline" className="min-h-11" disabled={capacity <= 0}
          onClick={() => open(cameraInputRef.current, "work_order")} data-testid="document-attach-camera">
          <Camera className="h-4 w-4 mr-2" aria-hidden /> Photograph work order
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={capacity <= 0}
          onClick={() => open(fileInputRef.current, "work_order")} data-testid="document-attach-work-order">
          <ClipboardList className="h-4 w-4 mr-2" aria-hidden /> Choose work order
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={capacity <= 0}
          onClick={() => open(fileInputRef.current, "document")} data-testid="document-attach-relevant">
          <FileText className="h-4 w-4 mr-2" aria-hidden /> Other document
        </Button>
        <input ref={cameraInputRef} type="file" accept={PHOTO_ACCEPT} capture="environment" className="hidden"
          onChange={choose} data-testid="document-attach-camera-input" />
        <input ref={fileInputRef} type="file" accept={ACCEPT} multiple className="hidden"
          onChange={choose} data-testid="document-attach-input" />
      </div>

      {(items.length > 0 || queue.length > 0) && (
        <ul className="space-y-2" data-testid="document-attach-list" aria-live="polite">
          {items.map((item) => {
            const name = item.originalName || kindLabel(item.kind);
            return (
              <li key={item.id} className="flex items-center gap-3 rounded border border-border/80 pl-3">
                <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0 flex-1 py-2">
                  <p className="truncate text-sm font-medium">{name}</p>
                  <p className="text-sm text-muted-foreground">{kindLabel(item.kind)}, {formatBytes(item.bytes)}. {statusLabel(item)}.</p>
                </div>
                <button type="button" aria-label={`Remove ${name}`} onClick={() => removeUploaded(item.id)} data-testid={`document-remove-${item.id}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Trash2 className="h-4 w-4 text-destructive" aria-hidden />
                </button>
              </li>
            );
          })}
          {queue.map((entry) => entry.error
            ? <UploadFailure key={entry.id} name={entry.file.name || "File"} reason={entry.error}
                onRetry={() => retry(entry)} onRemove={() => remove(entry.id)} />
            : (
              <li key={entry.id} className="flex items-center gap-3 rounded border border-dashed border-border px-3 py-2 text-sm">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
                <span className="min-w-0 truncate">Uploading {entry.file.name || "photo"}</span>
              </li>
            ))}
        </ul>
      )}

      <QuoteLines submissionId={submissionId} evidenceToken={evidenceToken} hasWorkOrder={items.some((item) => item.kind === "work_order")} />
    </div>
  );
};

export default DocumentAttachPanel;
