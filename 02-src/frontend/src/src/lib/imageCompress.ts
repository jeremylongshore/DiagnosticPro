/**
 * Client-side image compression for evidence uploads.
 * Best-effort: tries canvas-based resize to `maxLongEdge` (default 1280 px);
 * falls back to the original blob if the runtime has no OffscreenCanvas/HTMLCanvas
 * (Node/jsdom tests). Never throws.
 */

export interface CompressOptions {
  maxLongEdge?: number;
  mimeType?: 'image/jpeg' | 'image/webp' | 'image/png';
  quality?: number;
  maxBytes?: number;
}

const DEFAULT_MAX_LONG_EDGE = 1280;
const DEFAULT_MIME = 'image/jpeg' as const;
const DEFAULT_QUALITY = 0.82;

function isCanvasUsable(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext && c.getContext('2d'));
  } catch {
    return false;
  }
}

async function blobToImageBitmap(blob: Blob): Promise<HTMLImageElement | ImageBitmap | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob);
    } catch {
      // fall through to <img>
    }
  }
  if (typeof Image !== 'undefined') {
    return await new Promise<HTMLImageElement | null>((resolve) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  }
  return null;
}

/**
 * Compress a photo Blob. Returns a JPEG Blob (default) sized so its longest
 * edge <= maxLongEdge px. Always returns SOMETHING — the input blob if
 * canvas decoding isn't available.
 */
export async function compressImage(file: Blob | File, opts: CompressOptions = {}): Promise<Blob> {
  const maxLongEdge = opts.maxLongEdge ?? DEFAULT_MAX_LONG_EDGE;
  const mimeType = opts.mimeType ?? DEFAULT_MIME;
  const quality = opts.quality ?? DEFAULT_QUALITY;

  if (!isCanvasUsable()) return file;
  const img = await blobToImageBitmap(file);
  if (!img) return file;

  const w = (img as HTMLImageElement).naturalWidth ?? (img as ImageBitmap).width;
  const h = (img as HTMLImageElement).naturalHeight ?? (img as ImageBitmap).height;
  if (!w || !h) return file;

  const scale = Math.min(1, maxLongEdge / Math.max(w, h));
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(img as CanvasImageSource, 0, 0, targetW, targetH);

  return await new Promise<Blob>((resolve) => {
    canvas.toBlob((b) => resolve(b || file), mimeType, quality);
  });
}

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const isPhoto = (file: { type?: string }) => PHOTO_TYPES.has(String(file.type).toLowerCase());

/** Shrink a photo of any size to one the server accepts. Throws a message the customer can act on. */
export async function preparePhoto(file: File, opts: CompressOptions = {}): Promise<Blob> {
  if (!isPhoto(file)) throw new Error('Use a JPEG, PNG or WebP photo.');
  if (!file.size) throw new Error('That photo is empty. Choose another one.');
  const photo = await compressImage(file, opts);
  if (photo.size > (opts.maxBytes ?? MAX_PHOTO_BYTES)) throw new Error('This browser could not shrink that photo. Try a smaller one.');
  return photo;
}
