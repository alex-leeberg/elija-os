/**
 * `useImageUpload` — busy state + concurrency guard around `uploadImage`.
 *
 * Every upload surface needs exactly the same three things: a spinner while
 * the (compress → authorize → PUT) cycle runs, a hard block on a second file
 * while one is in flight, and a typed reason on failure. Doing that inline in
 * each component is how we ended up with a CMS uploader that gave no feedback
 * at all.
 */

import { useCallback, useRef, useState } from "react";

import {
  ImageUploadError,
  uploadImage,
  type ImageUploadRequest,
  type ImageUploadResult,
} from "./imageUpload";

export type ImageUploadState = {
  busy: boolean;
  phase: "idle" | "compressing" | "uploading";
  error: ImageUploadError["reason"] | null;
};

export function useImageUpload() {
  const [state, setState] = useState<ImageUploadState>({
    busy: false,
    phase: "idle",
    error: null,
  });
  const inFlight = useRef(false);

  const start = useCallback(
    async (request: ImageUploadRequest): Promise<ImageUploadResult | null> => {
      // Concurrency guard: a double click must not queue a second upload.
      if (inFlight.current) return null;
      inFlight.current = true;
      setState({ busy: true, phase: "compressing", error: null });
      try {
        const result = await uploadImage({
          ...request,
          requestTicket: async (meta) => {
            setState({ busy: true, phase: "uploading", error: null });
            return request.requestTicket(meta);
          },
        });
        setState({ busy: false, phase: "idle", error: null });
        return result;
      } catch (err) {
        const reason = err instanceof ImageUploadError ? err.reason : "upload";
        setState({ busy: false, phase: "idle", error: reason });
        throw err;
      } finally {
        inFlight.current = false;
      }
    },
    [],
  );

  return { ...state, upload: start };
}
