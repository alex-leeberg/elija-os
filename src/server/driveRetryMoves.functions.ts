/**
 * Audit follow-up — server function for "Retry failed moves" (admin-only).
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { retryFailedDriveMoves } from "./driveRetryMoves.server";

const Schema = z.object({
  accessToken: z.string().min(1),
  limit: z.number().int().positive().max(200).optional(),
});

export const retryFailedDriveMovesFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Schema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return retryFailedDriveMoves({
      familyId: admin.familyId,
      limit: data.limit ?? 50,
    });
  });
