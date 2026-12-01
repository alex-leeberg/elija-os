/**
 * Unified image upload helper (client side).
 *
 * One path for every surface: compress in the browser → ask the server for a
 * scoped signed upload URL → PUT the bytes straight to Storage. No base64
 * round-trip through a server function (that inflated payloads by 33 % and
 * capped us at 8 MB), and no raw 10 MB phone photos on the wire.
 *
 * Visibility is a property of the BUCKET + read path, not of this call:
 *  - `cms`           → private bucket, read via signed URL in-app and via the
 *                      `/api/public/cms-image/*` passthrough for crawlers.
 *  - `symbol-assets` → private, read via the authenticated symbol proxy.
 *  - `avatars`       → private, read via short-lived signed URLs.
 */

import {
  compressImage,
  ImageCompressionError,
  type ImagePresetKey,
  type ImageRejection,
} from "@elija-os/core/images/compressImage";

import { supabase } from "@/integrations/supabase/client";

export type ImageVisibility = "public" | "private";

export type SignedUploadTicket = { storagePath: string; token: string };

export type ImageUploadRequest = {
  file: File;
  preset: ImagePresetKey;
  bucket: string;
  /** `public` buckets are still private in Storage; this documents the read path. */
  visibility: ImageVisibility;
  /** Server function that authorizes the caller and mints the signed upload URL. */
  requestTicket: (meta: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }) => Promise<SignedUploadTicket>;
};

export type ImageUploadResult = {
  /** Bucket-relative object key — this is what gets persisted on rows. */
  path: string;
  bucket: string;
  visibility: ImageVisibility;
  mimeType: string;
  bytes: number;
  originalBytes: number;
  width: number;
  height: number;
};

export class ImageUploadError extends Error {
  reason: ImageRejection | "upload" | "authorize";
  /** Underlying message (e.g. the server's rejection) so callers can refine. */
  detail: string;
  constructor(reason: ImageUploadError["reason"], cause?: unknown) {
    const detail = cause instanceof Error ? cause.message : cause ? String(cause) : "";
    super(detail ? `image-upload-${reason}: ${detail}` : `image-upload-${reason}`);
    this.reason = reason;
    this.detail = detail;
    this.name = "ImageUploadError";
    if (cause instanceof Error) this.stack = cause.stack;
  }
}

export async function uploadImage(request: ImageUploadRequest): Promise<ImageUploadResult> {
  let optimized;
  try {
    optimized = await compressImage(request.file, request.preset);
  } catch (err) {
    if (err instanceof ImageCompressionError) throw new ImageUploadError(err.reason, err);
    throw new ImageUploadError("compress", err);
  }

  let ticket: SignedUploadTicket;
  try {
    ticket = await request.requestTicket({
      fileName: optimized.fileName,
      mimeType: optimized.mimeType,
      sizeBytes: optimized.optimizedSizeBytes,
    });
  } catch (err) {
    throw new ImageUploadError("authorize", err);
  }

  const { error } = await supabase.storage
    .from(request.bucket)
    .uploadToSignedUrl(ticket.storagePath, ticket.token, optimized.blob, {
      contentType: optimized.mimeType,
    });
  if (error) throw new ImageUploadError("upload", error);

  return {
    path: ticket.storagePath,
    bucket: request.bucket,
    visibility: request.visibility,
    mimeType: optimized.mimeType,
    bytes: optimized.optimizedSizeBytes,
    originalBytes: optimized.originalSizeBytes,
    width: optimized.width,
    height: optimized.height,
  };
}
