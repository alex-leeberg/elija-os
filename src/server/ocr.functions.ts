/**
 * Epic 9.14 — Server functions for the OCR pipeline.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { pollAllFamilies, regenerateDocumentOcr } from "./ocr.server";

const TriggerSchema = z.object({
  accessToken: z.string().min(1),
  limitPerFamily: z.number().int().positive().max(50).optional(),
});

export const triggerDrivePollNowFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TriggerSchema.parse(data))
  .handler(async ({ data }) => {
    // Verify the caller is a family admin before running the (expensive) poll.
    await getVerifiedAdminFamily(data.accessToken);
    return pollAllFamilies({ limitPerFamily: data.limitPerFamily ?? 20 });
  });

const RegenerateSchema = z.object({
  accessToken: z.string().min(1),
  documentId: z.string().uuid(),
  mode: z.enum(["soft", "hard"]),
});

export const regenerateDocumentOcrFn = createServerFn({ method: "POST" })
  .inputValidator((data) => RegenerateSchema.parse(data))
  .handler(async ({ data }) =>
    regenerateDocumentOcr({
      accessToken: data.accessToken,
      documentId: data.documentId,
      mode: data.mode,
    }),
  );
