import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { z } from "zod";

import {
  getMasterPinStatus,
  signInWithMasterPin,
  updateMasterPin,
} from "./adminPinAuth.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const SignInSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, "PIN must be 6 digits"),
});

const UpdatePinSchema = z.object({
  accessToken: z.string().min(1),
  newPin: z.string().regex(/^\d{6}$/, "PIN must be 6 digits"),
});

const StatusSchema = z.object({ accessToken: z.string().min(1) });

function resolveClientIp(): string {
  // Trust the platform-provided forwarded headers in addition to the socket IP.
  const forwarded =
    getRequestHeader("x-forwarded-for") ||
    getRequestHeader("cf-connecting-ip") ||
    getRequestHeader("x-real-ip");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return getRequestIP({ xForwardedFor: true }) || "unknown";
}

export const signInWithMasterPinFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SignInSchema.parse(data))
  .handler(async ({ data }) => {
    const ip = resolveClientIp();
    return signInWithMasterPin({ pin: data.pin, ip });
  });

export const updateMasterPinFn = createServerFn({ method: "POST" })
  .inputValidator((data) => UpdatePinSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    return updateMasterPin({
      newPin: data.newPin,
      actorUserId: admin.userId,
      actorEmail: admin.email,
    });
  });

export const getMasterPinStatusFn = createServerFn({ method: "POST" })
  .inputValidator((data) => StatusSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (admin.role !== "admin") throw new Error("admin-role-required");
    return getMasterPinStatus();
  });
