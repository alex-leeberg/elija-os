/**
 * Unified image pipeline — one compression + validation contract for every
 * upload surface in the app (CMS hero images, member avatars, symbol images).
 *
 * Why this exists: families upload raw 10 MB phone photos. Sending those over
 * the network destroys load time for children on bad connections and bloats
 * storage. Everything is downscaled and re-encoded in the browser BEFORE it
 * hits the network, using canvas (no extra dependency).
 *
 * The pure helpers (presets, dimension math, validation, extensions) live here
 * so they are unit-testable; `compressImage` is the only DOM-dependent export.
 */

export type ImagePresetKey = "symbol" | "avatar" | "hero" | "feature" | "social";

export type ImagePreset = {
  /** Longest edge after downscaling. */
  maxDimension: number;
  /** Stop the quality ladder once the encode lands at or below this. */
  targetBytes: number;
  /** Reject outright if even the last ladder step exceeds this. */
  hardMaxBytes: number;
  /** Fill transparent pixels with white (photos) or keep alpha (icons). */
  flatten: boolean;
};

export const IMAGE_PRESETS: Record<ImagePresetKey, ImagePreset> = {
  // Kid-facing symbol tiles AND the big active card: on a retina tablet the
  // active card renders ~900–1100 device px wide (card size x DPR x 1.2 crop),
  // so 800px used to upscale and look soft. 1600px covers that with headroom.
  symbol: { maxDimension: 1600, targetBytes: 400 * 1024, hardMaxBytes: 800 * 1024, flatten: true },
  // Member avatars: rendered at <=48px, so 512 is already generous.
  avatar: { maxDimension: 512, targetBytes: 120 * 1024, hardMaxBytes: 250 * 1024, flatten: true },
  // Marketing hero images: full-width, quality matters more than bytes.
  hero: { maxDimension: 1920, targetBytes: 500 * 1024, hardMaxBytes: 1024 * 1024, flatten: false },
  // Feature-card photos: rendered 16:9 at full card width, which is ~1200
  // device px on a retina phone. 1600 keeps that crisp without hero-sized bytes.
  feature: { maxDimension: 1600, targetBytes: 400 * 1024, hardMaxBytes: 900 * 1024, flatten: true },
  // Link previews use the Open Graph standard frame and must stay comfortably
  // below the size caps used by WhatsApp, LinkedIn and X.
  social: { maxDimension: 1200, targetBytes: 350 * 1024, hardMaxBytes: 600 * 1024, flatten: true },
};

export function socialCropRect(width: number, height: number) {
  const targetRatio = 1200 / 630;
  const sourceRatio = width / height;
  if (!width || !height) return { sx: 0, sy: 0, width: 0, height: 0 };
  if (sourceRatio > targetRatio) {
    const cropWidth = height * targetRatio;
    return { sx: (width - cropWidth) / 2, sy: 0, width: cropWidth, height };
  }
  const cropHeight = width / targetRatio;
  return { sx: 0, sy: (height - cropHeight) / 2, width, height: cropHeight };
}

/** Source types we accept from a file picker. */
export const ACCEPTED_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/avif",
  "image/heic",
  "image/heif",
] as const;

/** Value for an `<input type="file" accept>` attribute. */
export const IMAGE_ACCEPT_ATTRIBUTE = ACCEPTED_IMAGE_MIME_TYPES.join(",");

/** Absolute ceiling on the *source* file, before compression. */
export const IMAGE_SOURCE_MAX_BYTES = 25 * 1024 * 1024;

export type ImageRejection = "type" | "size" | "empty" | "decode" | "compress";

export type ImageValidation = { ok: true } | { ok: false; reason: ImageRejection };

/**
 * Pre-flight check on the raw picked file. Compression shrinks almost
 * anything, so the source limit is deliberately generous — it only exists to
 * stop someone handing us a 200 MB RAW file.
 */
export function validateImageSource(file: { type: string; size: number }): ImageValidation {
  if (!file.size) return { ok: false, reason: "empty" };
  const type = (file.type || "").toLowerCase();
  if (!(ACCEPTED_IMAGE_MIME_TYPES as readonly string[]).includes(type)) {
    return { ok: false, reason: "type" };
  }
  if (file.size > IMAGE_SOURCE_MAX_BYTES) return { ok: false, reason: "size" };
  return { ok: true };
}

/** Downscale math: preserve aspect ratio, never upscale, never go below 1px. */
export function scaledDimensions(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  if (!width || !height || width < 0 || height < 0) return { width: 0, height: 0 };
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Progressive downscale ladder: a single canvas jump from e.g. 4032px to 1600px
 * drops most source pixels on the floor and leaves ragged edges. Halving until
 * we are within 2x of the target and only then drawing the final size keeps
 * edges smooth (classic mipmap-style resampling).
 *
 * Returns every intermediate size EXCLUDING the source and INCLUDING the target,
 * so callers can simply iterate. A downscale factor <= 2 yields just the target.
 */
export function downscaleLadder(
  width: number,
  height: number,
  target: { width: number; height: number },
): Array<{ width: number; height: number }> {
  if (!width || !height || !target.width || !target.height) return [];
  const steps: Array<{ width: number; height: number }> = [];
  let currentWidth = width;
  let currentHeight = height;
  // Guard against pathological loops on absurd inputs.
  for (let i = 0; i < 12; i += 1) {
    const halfWidth = Math.floor(currentWidth / 2);
    const halfHeight = Math.floor(currentHeight / 2);
    if (halfWidth <= target.width || halfHeight <= target.height) break;
    currentWidth = Math.max(1, halfWidth);
    currentHeight = Math.max(1, halfHeight);
    steps.push({ width: currentWidth, height: currentHeight });
  }
  steps.push({ width: target.width, height: target.height });
  return steps;
}

export type OptimizedImageMime = "image/webp" | "image/jpeg" | "image/png";

/** Storage-safe extension for an encoded image. */
export function imageExtension(mimeType: string): string {
  switch ((mimeType || "").toLowerCase()) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/avif":
      return "avif";
    default:
      return "jpg";
  }
}

/** Quality ladder used for both webp and the jpeg fallback. */
export const IMAGE_QUALITY_LADDER = [0.82, 0.72, 0.62, 0.52, 0.42, 0.34] as const;

export type OptimizedImage = {
  blob: Blob;
  fileName: string;
  mimeType: OptimizedImageMime;
  width: number;
  height: number;
  originalSizeBytes: number;
  optimizedSizeBytes: number;
};

export class ImageCompressionError extends Error {
  reason: ImageRejection;
  constructor(reason: ImageRejection) {
    super(`image-${reason}`);
    this.reason = reason;
    this.name = "ImageCompressionError";
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));
}

async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file, { imageOrientation: "from-image" });
  }
  const imageUrl = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new ImageCompressionError("decode"));
      element.src = imageUrl;
    });
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

/**
 * Downscale + re-encode a picked file for the given preset.
 * Throws `ImageCompressionError` with a typed reason so every caller can map
 * to the same set of user-facing messages.
 */
export async function compressImage(
  file: File,
  presetKey: ImagePresetKey,
): Promise<OptimizedImage> {
  const preset = IMAGE_PRESETS[presetKey];
  const check = validateImageSource({ type: file.type, size: file.size });
  if (!check.ok) throw new ImageCompressionError(check.reason);

  const source = await decodeImage(file);
  const isSocial = presetKey === "social";
  const target = isSocial
    ? { width: 1200, height: 630 }
    : scaledDimensions(source.width, source.height, preset.maxDimension);
  if (!target.width || !target.height) throw new ImageCompressionError("decode");

  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  const context = canvas.getContext("2d", { alpha: !preset.flatten });
  if (!context) throw new ImageCompressionError("compress");

  // Step the source down in halves first (see downscaleLadder), then draw the
  // final size. Each intermediate stage lives on its own scratch canvas.
  const crop = isSocial ? socialCropRect(source.width, source.height) : null;
  const ladder = isSocial ? [] : downscaleLadder(source.width, source.height, target);
  let stage: CanvasImageSource = source as CanvasImageSource;
  for (const step of ladder.slice(0, -1)) {
    const scratch = document.createElement("canvas");
    scratch.width = step.width;
    scratch.height = step.height;
    const scratchContext = scratch.getContext("2d", { alpha: true });
    if (!scratchContext) break;
    scratchContext.imageSmoothingEnabled = true;
    scratchContext.imageSmoothingQuality = "high";
    scratchContext.drawImage(stage, 0, 0, step.width, step.height);
    stage = scratch;
  }

  if (preset.flatten) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  if (crop) {
    context.drawImage(stage, crop.sx, crop.sy, crop.width, crop.height, 0, 0, target.width, target.height);
  } else {
    context.drawImage(stage, 0, 0, target.width, target.height);
  }
  if ("close" in source) source.close();


  let best: Blob | null = null;
  let bestMime: OptimizedImageMime = "image/webp";

  for (const quality of IMAGE_QUALITY_LADDER) {
    const blob = await canvasToBlob(canvas, "image/webp", quality);
    if (!blob) break;
    best = blob;
    bestMime = "image/webp";
    if (blob.size <= preset.targetBytes) break;
  }

  // WebP unsupported (or still too heavy) — fall back to JPEG.
  if (!best || best.size > preset.targetBytes) {
    for (const quality of IMAGE_QUALITY_LADDER) {
      const blob = await canvasToBlob(canvas, "image/jpeg", quality);
      if (!blob) break;
      if (!best || blob.size < best.size) {
        best = blob;
        bestMime = "image/jpeg";
      }
      if (blob.size <= preset.targetBytes) break;
    }
  }

  if (!best) throw new ImageCompressionError("compress");
  if (best.size > preset.hardMaxBytes) throw new ImageCompressionError("size");

  const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
  return {
    blob: best,
    fileName: `${baseName}.${imageExtension(bestMime)}`,
    mimeType: bestMime,
    width: target.width,
    height: target.height,
    originalSizeBytes: file.size,
    optimizedSizeBytes: best.size,
  };
}
