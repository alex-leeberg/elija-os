import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import {
  cancelFamilyErasure,
  exportFamilyData,
  getFamilyErasureStatus,
  requestFamilyErasure,
  type GdprCancelResult,
  type GdprErasureResult,
  type GdprErasureStatus,
  type GdprExportResult,
} from "./gdpr.server";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

const ErasureSchema = AccessTokenSchema.extend({
  /** Literal confirmation typed by the user in the UI. */
  confirmation: z.string().min(1),
});

/** GDPR Art. 15/20 — build the family data export and return a 7-day signed URL. */
export const exportFamilyDataFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }): Promise<GdprExportResult> => exportFamilyData(data.accessToken));

/** GDPR Art. 17 — soft-delete the entire family account (30-day grace period). */
export const requestFamilyErasureFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => ErasureSchema.parse(data))
  .handler(async ({ data }): Promise<GdprErasureResult> => {
    if (data.confirmation.trim().toUpperCase() !== "DELETE") {
      throw new Error("erasure-confirmation-mismatch");
    }
    return requestFamilyErasure(data.accessToken);
  });

/** GDPR Art. 17 — undo a pending erasure while the grace period is running. */
export const cancelFamilyErasureFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }): Promise<GdprCancelResult> => cancelFamilyErasure(data.accessToken));

/**
 * Grace-period state for the Settings banner (pending erasure + countdown).
 * Read-only background check mounted in the app shell: it verifies the caller
 * via the access token inside `getFamilyErasureStatus` and degrades to a
 * neutral status instead of throwing a raw 401 Response (which blanked the
 * screen whenever the session was not ready, e.g. demo / kid view).
 */
export const getFamilyErasureStatusFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }): Promise<GdprErasureStatus> => {
    try {
      return await getFamilyErasureStatus(data.accessToken);
    } catch (err) {
      console.warn("[gdpr] erasure status unavailable", err instanceof Error ? err.message : err);
      return {
        familyId: "",
        erasureRequestedAt: null,
        purgeAfter: null,
        purgedAt: null,
        offboardingReason: null,
      };
    }
  });

