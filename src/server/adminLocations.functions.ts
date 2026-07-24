import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  createLocation,
  listFamilyLocations,
  softDeleteLocation,
  updateLocation,
} from "./adminLocations.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const ZoneSchema = z.enum(["ground_floor", "upstairs", "basement", "outside", "vehicle", "external", "other"]);

const TokenSchema = z.object({ accessToken: z.string().min(1) });

const ListSchema = TokenSchema;

const CreateSchema = TokenSchema.extend({
  label: z.string().min(1).max(80),
  zone: ZoneSchema,
  sortOrder: z.number().int().min(0).max(999).optional(),
});

const UpdateSchema = CreateSchema.extend({ locationId: z.string().uuid() });

const DeleteSchema = TokenSchema.extend({ locationId: z.string().uuid() });

export const listAdminLocations = createServerFn({ method: "POST" })
  .inputValidator((data) => ListSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const rows = await listFamilyLocations(admin.familyId);
    return { ok: true, locations: rows };
  });

export const createAdminLocation = createServerFn({ method: "POST" })
  .inputValidator((data) => CreateSchema.parse(data))
  .handler(async ({ data }) => createLocation(data.accessToken, data));

export const updateAdminLocation = createServerFn({ method: "POST" })
  .inputValidator((data) => UpdateSchema.parse(data))
  .handler(async ({ data }) => updateLocation(data.accessToken, data.locationId, data));

export const deleteAdminLocation = createServerFn({ method: "POST" })
  .inputValidator((data) => DeleteSchema.parse(data))
  .handler(async ({ data }) => softDeleteLocation(data.accessToken, data.locationId));
