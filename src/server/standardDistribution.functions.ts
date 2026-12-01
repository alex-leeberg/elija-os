import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { StandardDistributionResult } from "@elija-os/core/content/standardDistribution";

const InputSchema = z.object({
  accessToken: z.string().min(1),
  /** Defaults to a dry run: the founder always sees the numbers first. */
  dryRun: z.boolean().optional(),
});

export const previewStandardDistribution = createServerFn({ method: "POST" })
  .inputValidator((data) => InputSchema.omit({ dryRun: true }).parse(data))
  .handler(async ({ data }): Promise<StandardDistributionResult> => {
    const { distributeStandardActivitiesAsFounder } = await import(
      "./standardDistribution.server"
    );
    return distributeStandardActivitiesAsFounder(data.accessToken, { dryRun: true });
  });

export const runStandardDistribution = createServerFn({ method: "POST" })
  .inputValidator((data) => InputSchema.parse(data))
  .handler(async ({ data }): Promise<StandardDistributionResult> => {
    const { distributeStandardActivitiesAsFounder } = await import(
      "./standardDistribution.server"
    );
    return distributeStandardActivitiesAsFounder(data.accessToken, {
      dryRun: data.dryRun ?? false,
    });
  });

/**
 * Manual reconcile. Instant propagation already runs on every founder save, so
 * this is the "make sure everything is in sync" button: it republishes to the
 * template and demo master and rolls out any missing standard activity. Safe to
 * press at any time — every step is idempotent and insert-only.
 */
export const syncStandardContentNow = createServerFn({ method: "POST" })
  .inputValidator((data) => InputSchema.omit({ dryRun: true }).parse(data))
  .handler(async ({ data }) => {
    const { getVerifiedAdminFamily } = await import("./plannerSync.server");
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (!admin.isFounder) throw new Error("founder-required");
    const { propagateStandardContentNow } = await import("./standardDistribution.server");
    return propagateStandardContentNow({ reason: "founder-manual-sync" });
  });
