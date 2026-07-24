import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  listCaregivers,
  softDeleteCaregiver,
  upsertCaregiver,
} from "./caregiverProfiles.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const AccessSchema = z.object({ accessToken: z.string().min(1) });

const UpsertSchema = AccessSchema.extend({
  id: z.string().uuid().nullable().optional(),
  role: z.enum(["father", "mother", "caregiver", "other"]),
  displayName: z.string().trim().min(1).max(80),
  pronouns: z.string().trim().max(40).nullable().optional(),
  timezone: z.string().trim().max(60).optional(),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  preferredChannel: z.enum(["web", "sms", "either"]).optional(),
  preferredLanguage: z.enum(["de", "en"]).optional(),
  commStyle: z.string().trim().max(1000).nullable().optional(),
  responsibilities: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  goals: z.string().trim().max(1000).nullable().optional(),
  escalationPriority: z.number().int().min(1).max(999).optional(),
  linkedPhoneId: z.string().uuid().nullable().optional(),
  userId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
});

const DeleteSchema = AccessSchema.extend({ id: z.string().uuid() });

export const listCaregiverProfilesFn = createServerFn({ method: "POST" })
  .inputValidator((d) => AccessSchema.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return listCaregivers(admin.familyId);
  });

export const upsertCaregiverProfileFn = createServerFn({ method: "POST" })
  .inputValidator((d) => UpsertSchema.parse(d))
  .handler(async ({ data }) => upsertCaregiver(data.accessToken, data));

export const deleteCaregiverProfileFn = createServerFn({ method: "POST" })
  .inputValidator((d) => DeleteSchema.parse(d))
  .handler(async ({ data }) => softDeleteCaregiver(data.accessToken, data.id));
