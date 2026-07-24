/**
 * Step 3 (Recovery Scan) — Server function endpoint. Admin-only.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { recoveryScanProcessedFolder } from "./ocrRecovery.server";

const Schema = z.object({
  accessToken: z.string().min(1),
  limit: z.number().int().positive().max(100).optional(),
});

export const recoveryScanProcessedFolderFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Schema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return recoveryScanProcessedFolder({
      familyId: admin.familyId,
      limit: data.limit ?? 25,
    });
  });
