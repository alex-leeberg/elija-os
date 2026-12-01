import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getActiveChildProfile, upsertChildProfile } from "./childProfile.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const Access = z.object({ accessToken: z.string().min(1) });

const Upsert = Access.extend({
  displayName: z.string().trim().max(80).optional(),
  photoPath: z.string().trim().max(400).nullable().optional(),
  pronouns: z.string().trim().max(40).nullable().optional(),
  biologicalSex: z.enum(["male", "female"]).nullable().optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  diagnosis: z.string().trim().max(2000).nullable().optional(),
  sensoryProfile: z.string().trim().max(2000).nullable().optional(),
  communicationStyle: z.string().trim().max(2000).nullable().optional(),
  interests: z.string().trim().max(2000).nullable().optional(),
  triggers: z.string().trim().max(2000).nullable().optional(),
  calmingStrategies: z.string().trim().max(2000).nullable().optional(),
  rulesOfEngagement: z.string().trim().max(2000).nullable().optional(),
  freeformNotes: z.string().trim().max(4000).nullable().optional(),
});

export const getChildProfileFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const profile = await getActiveChildProfile(admin.familyId);
    if (!profile) return null;
    // The photo lives in the PRIVATE avatars bucket; the client gets a
    // short-lived signed URL, never a bucket path it could not read anyway.
    const { resolveAvatarUrl } = await import("./familyMembers.server");
    return { ...profile, photoUrl: await resolveAvatarUrl(profile.photoPath) };
  });

export const upsertChildProfileFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Upsert.parse(d))
  .handler(async ({ data }) => upsertChildProfile(data.accessToken, data));
