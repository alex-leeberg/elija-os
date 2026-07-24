export const SYMBOL_IMAGE_MAX_DIMENSION = 800;
export const SYMBOL_IMAGE_TARGET_BYTES = 100 * 1024;
export const SYMBOL_IMAGE_SOFT_MAX_BYTES = 100 * 1024;
export const SYMBOL_IMAGE_HARD_MAX_BYTES = 200 * 1024;

export type OptimizedSymbolImage = {
  blob: Blob;
  fileName: string;
  mimeType: "image/webp" | "image/jpeg" | "image/png";
  width: number;
  height: number;
  originalSizeBytes: number;
  optimizedSizeBytes: number;
};

function extensionForMime(mimeType: OptimizedSymbolImage["mimeType"]) {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/png") return "png";
  return "webp";
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));
}

async function decodeImage(file: File) {
  if ("createImageBitmap" in window) return createImageBitmap(file, { imageOrientation: "from-image" });
  const imageUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("symbol-image-decode-failed"));
      element.src = imageUrl;
    });
    return image;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export async function optimizeSymbolImage(file: File): Promise<OptimizedSymbolImage> {
  if (!file.type.startsWith("image/")) throw new Error("symbol-image-type-invalid");

  const source = await decodeImage(file);
  const sourceWidth = source.width;
  const sourceHeight = source.height;
  if (!sourceWidth || !sourceHeight) throw new Error("symbol-image-decode-failed");

  const scale = Math.min(1, SYMBOL_IMAGE_MAX_DIMENSION / Math.max(sourceWidth, sourceHeight));
  const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
  const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("symbol-image-canvas-unavailable");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, targetWidth, targetHeight);
  if ("close" in source) source.close();

  const qualities = [0.7, 0.6, 0.5, 0.42, 0.35, 0.28];
  let bestBlob: Blob | null = null;
  let bestMimeType: OptimizedSymbolImage["mimeType"] = "image/webp";
  for (const quality of qualities) {
    const blob = await canvasToBlob(canvas, "image/webp", quality);
    if (!blob) break;
    bestBlob = blob;
    bestMimeType = "image/webp";
    if (blob.size <= SYMBOL_IMAGE_SOFT_MAX_BYTES) break;
  }

  // Fallback to JPEG if webp unsupported or still too large
  if (!bestBlob || bestBlob.size > SYMBOL_IMAGE_SOFT_MAX_BYTES) {
    for (const quality of [0.7, 0.6, 0.5, 0.4]) {
      const blob = await canvasToBlob(canvas, "image/jpeg", quality);
      if (!blob) break;
      if (!bestBlob || blob.size < bestBlob.size) {
        bestBlob = blob;
        bestMimeType = "image/jpeg";
      }
      if (blob.size <= SYMBOL_IMAGE_SOFT_MAX_BYTES) break;
    }
  }

  if (!bestBlob) throw new Error("symbol-image-compress-failed");
  if (bestBlob.size > SYMBOL_IMAGE_HARD_MAX_BYTES) throw new Error("symbol-image-too-large-after-compression");

  const baseName = file.name.replace(/\.[^.]+$/, "") || "symbol-image";
  return {
    blob: bestBlob,
    fileName: `${baseName}.${extensionForMime(bestMimeType)}`,
    mimeType: bestMimeType,
    width: targetWidth,
    height: targetHeight,
    originalSizeBytes: file.size,
    optimizedSizeBytes: bestBlob.size,
  };
}