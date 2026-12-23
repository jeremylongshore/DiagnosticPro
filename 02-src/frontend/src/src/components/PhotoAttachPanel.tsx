import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, Image as ImageIcon, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import UploadFailure from "@/components/UploadFailure";
import { useUploadQueue } from "@/hooks/useUploadQueue";
import { preparePhoto } from "@/lib/imageCompress";
import {
  defaultEvidenceTransport,
  deleteEvidence,
  listEvidence,
  uploadEvidence,
  type EvidenceItem,
  type EvidenceTransport
} from "@/services/evidence";

const MAX_PHOTOS = 3;
const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";

export interface PhotoAttachPanelProps {
  submissionId: string;
  evidenceToken: string;
  transport?: EvidenceTransport;
  onBusyChange?: (busy: boolean) => void;
}

export const PhotoAttachPanel = ({ submissionId, evidenceToken, transport = defaultEvidenceTransport, onBusyChange }: PhotoAttachPanelProps) => {
  const [items, setItems] = useState<EvidenceItem[]>([]);
  // The server never sends a photo back, so thumbnails come from this device.
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const urls = useRef<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const { queue, add, retry, remove } = useUploadQueue<"photo">(
    async (file) => {
      const photo = await preparePhoto(file);
      const item = await uploadEvidence(submissionId, photo, file.name || "photo.jpg", transport, evidenceToken);
      const url = URL.createObjectURL(photo);
      urls.current.push(url);
      setPreviews((all) => ({ ...all, [item.id]: url }));
      return item;
    },
    (item) => setItems((all) => [...all, item]),
    onBusyChange,
  );

  useEffect(() => {
    let cancelled = false;
    listEvidence(submissionId, transport, evidenceToken)
      .then((list) => { if (!cancelled) setItems(list); })
      .catch((err: Error) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [submissionId, transport, evidenceToken]);

  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const capacity = MAX_PHOTOS - items.length - queue.length;

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = ""; // so the same photo can be chosen again
    setError(files.length > capacity ? `Up to ${MAX_PHOTOS} photos. The extra ones were left out.` : null);
    add(files.slice(0, capacity), "photo");
  }

  async function removeUploaded(id: string) {
    setError(null);
    try {
      await deleteEvidence(submissionId, id, transport, evidenceToken);
      setItems((all) => all.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove that photo. Try again.");
    }
  }

  const failed = queue.filter((entry) => entry.error);
  const uploading = queue.filter((entry) => !entry.error);

  return (
    <div className="rounded-lg border border-border bg-card p-5 space-y-4">
      <div>
        <h3 className="font-semibold text-base flex items-center gap-2">
          <Camera className="h-4 w-4" aria-hidden /> Photos of the problem (optional)
        </h3>
        <p className="text-sm text-muted-foreground mt-1">
          Up to {MAX_PHOTOS}. Warning lights, leaks, damage and part labels help most. Any size: we shrink them for you.
        </p>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex items-center gap-2 flex-wrap">
        <Button type="button" variant="outline" className="min-h-11" disabled={capacity <= 0}
          onClick={() => cameraInputRef.current?.click()} data-testid="photo-attach-camera">
          <Camera className="h-4 w-4 mr-2" aria-hidden /> Take photo
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={capacity <= 0}
          onClick={() => fileInputRef.current?.click()} data-testid="photo-attach-library">
          <ImageIcon className="h-4 w-4 mr-2" aria-hidden /> Choose photos
        </Button>
        <input ref={cameraInputRef} type="file" accept={PHOTO_ACCEPT} capture="environment" className="hidden"
          onChange={choose} data-testid="photo-attach-camera-input" />
        <input ref={fileInputRef} type="file" accept={PHOTO_ACCEPT} multiple className="hidden"
          onChange={choose} data-testid="photo-attach-library-input" />
      </div>

      <p role="status" className="sr-only">
        {uploading.length ? `Uploading ${uploading.length} photo${uploading.length === 1 ? "" : "s"}` : items.length ? `${items.length} photo${items.length === 1 ? "" : "s"} attached` : ""}
      </p>

      {(items.length > 0 || uploading.length > 0) && (
        <ul className="grid grid-cols-3 gap-3" data-testid="photo-attach-grid">
          {items.map((item) => (
            <li key={item.id} className="relative aspect-square rounded border border-border overflow-hidden bg-muted/40">
              {previews[item.id]
                ? <img src={previews[item.id]} alt="Attached photo" className="object-cover w-full h-full" />
                : <span className="flex h-full items-center justify-center p-1 text-center text-xs text-muted-foreground">Photo, {Math.max(1, Math.round(item.bytes / 1024))} KB</span>}
              <button type="button" aria-label="Remove photo" onClick={() => removeUploaded(item.id)} data-testid={`photo-remove-${item.id}`}
                className="absolute top-0 right-0 flex h-11 w-11 items-center justify-center rounded-bl bg-background/90 hover:bg-background">
                <Trash2 className="h-4 w-4 text-destructive" aria-hidden />
              </button>
              <span className="absolute bottom-0 inset-x-0 bg-background/90 py-0.5 text-center text-xs">Attached</span>
            </li>
          ))}
          {uploading.map((entry) => (
            <li key={entry.id} className="flex aspect-square flex-col items-center justify-center gap-2 rounded border border-dashed text-xs text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden /> Uploading
            </li>
          ))}
        </ul>
      )}

      {failed.length > 0 && (
        <ul className="space-y-2">
          {failed.map((entry) => (
            <UploadFailure key={entry.id} name={entry.file.name || "Photo"} reason={entry.error!}
              onRetry={() => retry(entry)} onRemove={() => remove(entry.id)} />
          ))}
        </ul>
      )}
    </div>
  );
};

export default PhotoAttachPanel;
