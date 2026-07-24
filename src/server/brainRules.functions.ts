import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { BRAIN_RULES_BOUNDS, resolveBrainRules, saveBrainRules } from "./brainRules.server";

const Access = z.object({ accessToken: z.string().min(1) });

const PatchSchema = Access.extend({
  patch: z
    .object({
      heartbeatMinutes: z.number(),
      hrHighBpm: z.number(),
      hrLowBpm: z.number(),
      spo2LowPct: z.number(),
      moodLowThreshold: z.number(),
      eventThrottleMinutes: z.number(),
    })
    .partial(),
});

export const getBrainRulesFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const rules = await resolveBrainRules(admin.familyId);
    return { rules, bounds: BRAIN_RULES_BOUNDS };
  });

export const saveBrainRulesFn = createServerFn({ method: "POST" })
  .inputValidator((d) => PatchSchema.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (!admin.isSuperAdmin) throw new Error("super-admin-required");
    const rules = await saveBrainRules(admin.familyId, data.patch);
    return { rules, bounds: BRAIN_RULES_BOUNDS };
  });
