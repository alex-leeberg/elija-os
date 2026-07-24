import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  addFamilyInvite,
  getAdminSettingsState,
  removeFamilyInvite,
  updateElijaDevicePin,
  verifyAdminAccess,
} from "./adminSettings.server";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

const PinSchema = AccessTokenSchema.extend({
  pin: z.string().regex(/^\d{4}$/),
});

const InviteSchema = AccessTokenSchema.extend({
  email: z.string().email().max(254),
  role: z.enum(["admin", "caregiver"]),
});

const RemoveInviteSchema = AccessTokenSchema.extend({
  inviteId: z.string().uuid(),
});

export const verifyAdminAccessState = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => verifyAdminAccess(data.accessToken));

export const getAdminSettings = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => getAdminSettingsState(data.accessToken));

export const saveElijaDevicePin = createServerFn({ method: "POST" })
  .inputValidator((data) => PinSchema.parse(data))
  .handler(async ({ data }) => updateElijaDevicePin(data.accessToken, data.pin));

export const createFamilyInvite = createServerFn({ method: "POST" })
  .inputValidator((data) => InviteSchema.parse(data))
  .handler(async ({ data }) => addFamilyInvite(data.accessToken, data));

export const revokeFamilyInvite = createServerFn({ method: "POST" })
  .inputValidator((data) => RemoveInviteSchema.parse(data))
  .handler(async ({ data }) => removeFamilyInvite(data.accessToken, data.inviteId));
