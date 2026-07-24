/**
 * Phase 3B — Drive Inbox 30-day stats for the admin Settings card.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { getDriveInbox30dStats } from "./bearAgent.medicalContext.server";

const Schema = z.object({ accessToken: z.string().min(1) });

export const getDriveInbox30dStatsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Schema.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return getDriveInbox30dStats(admin.familyId);
  });
