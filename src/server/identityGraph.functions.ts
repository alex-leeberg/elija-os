import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  ensureCaregiverStubsForPhones,
  getCaregiverIdentityGraph,
} from "./identityGraph.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const Access = z.object({ accessToken: z.string().min(1) });

export const getCaregiverIdentityGraphFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    // Auto-stub ensures unlinked phones immediately get a caregiver profile
    await ensureCaregiverStubsForPhones(admin.familyId);
    return getCaregiverIdentityGraph(admin.familyId);
  });
