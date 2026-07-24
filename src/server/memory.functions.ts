import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { computeMeltdownRisk, recallMemory } from "./memory.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const RecallSchema = z.object({
  accessToken: z.string().min(1),
  query: z.string().min(1).max(500),
  limit: z.number().int().min(1).max(20).optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

const RiskSchema = z.object({ accessToken: z.string().min(1) });

export const recallMemoryFn = createServerFn({ method: "POST" })
  .inputValidator((data) => RecallSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return recallMemory({
      familyId: admin.familyId,
      query: data.query,
      limit: data.limit,
      fromDate: data.fromDate ?? null,
      toDate: data.toDate ?? null,
    });
  });

export const computeMeltdownRiskFn = createServerFn({ method: "POST" })
  .inputValidator((data) => RiskSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return computeMeltdownRisk(admin.familyId);
  });
