/**
 * Phase 9.11 — Unified Family Member RPC.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  getVerifiedAdminFamily,
  ROOT_ADMIN_EMAIL,
} from "./plannerSync.server";
import {
  createAvatarUploadTicket,
  createCaregiverPhotoTicket,
  listFamilyMembers,
  setCaregiverPhoto,
  setProfileAvatar,
} from "./familyMembers.server";
import { upsertCaregiver } from "./caregiverProfiles.server";
import { canCurateFamily } from "@elija-os/core/demo/familyCuration";

const canCurate = (admin: { isSuperAdmin: boolean; isFounder: boolean; familyId: string }) =>
  canCurateFamily({ isSuperAdmin: admin.isSuperAdmin, isFounder: admin.isFounder, familyId: admin.familyId });

const Access = z.object({ accessToken: z.string().min(1) });

export const listFamilyMembersFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const members = await listFamilyMembers(admin.familyId, admin.userId, ROOT_ADMIN_EMAIL);
    return { members, isSuperAdmin: admin.isSuperAdmin, canCurate: canCurate(admin) };
  });

const UpsertSchema = Access.extend({
  inviteId: z.string().uuid().nullable().optional(),
  caregiverProfileId: z.string().uuid().nullable().optional(),
  displayName: z.string().trim().min(1).max(80),
  role: z.enum(["admin", "caregiver"]),
  preferredChannel: z.enum(["web", "sms", "either"]).optional(),
  preferredLanguage: z.enum(["de", "en"]).optional(),
  commStyle: z.string().trim().max(1000).nullable().optional(),
  goals: z.string().trim().max(1000).nullable().optional(),
  responsibilities: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  quietHoursStart: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  quietHoursEnd: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  phoneNumber: z.string().trim().max(32).nullable().optional(),
  relationshipToChild: z.string().trim().max(80).nullable().optional(),
});

function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim().replace(/[\s()\-.]/g, "");
  if (!trimmed) return null;
  if (!/^\+[1-9]\d{6,14}$/.test(trimmed)) throw new Error("invalid-phone-e164");
  return trimmed;
}

/**
 * Fan-out write across profiles + caregiver_profiles + (optionally) user_roles.
 * Does NOT mutate invite identity; for invites use the existing add/remove fns.
 */
export const upsertFamilyMemberFn = createServerFn({ method: "POST" })
  .inputValidator((d) => UpsertSchema.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (!canCurate(admin)) throw new Error("super-admin-required");
    const client = supabaseAdmin as any;

    // 1. Resolve linked user via invite (if any).
    let userId: string | null = null;
    if (data.inviteId) {
      const { data: invite } = await client
        .from("family_invites")
        .select("accepted_by, role")
        .eq("id", data.inviteId)
        .eq("family_id", admin.familyId)
        .maybeSingle();
      userId = (invite?.accepted_by as string | null) ?? null;

      // Sync role on invite.
      if ((invite?.role as string | undefined) !== data.role) {
        await client
          .from("family_invites")
          .update({ role: data.role, updated_by: admin.userId })
          .eq("id", data.inviteId)
          .eq("family_id", admin.familyId);
      }
    }

    // 1b. If editing a caregiver row whose user_id is the caller (root admin
    //     editing themselves and whose invite isn't linked), still target
    //     their profile/user_roles update.
    if (!userId && data.caregiverProfileId) {
      const { data: cgRow0 } = await client
        .from("caregiver_profiles")
        .select("user_id")
        .eq("id", data.caregiverProfileId)
        .maybeSingle();
      const cgUserId = (cgRow0?.user_id as string | null) ?? null;
      if (cgUserId) userId = cgUserId;
    }

    // 2. Update display_name on profile (if user account exists).
    if (userId) {
      const { error: profErr } = await client
        .from("profiles")
        .update({ display_name: data.displayName, updated_by: admin.userId })
        .eq("id", userId);
      if (profErr) console.error("[upsertFamilyMember] profile update failed", profErr);

      // Sync user_roles.
      await client
        .from("user_roles")
        .update({ role: data.role, is_deleted: false, updated_by: admin.userId })
        .eq("family_id", admin.familyId)
        .eq("user_id", userId);
    }

    // 3. Upsert caregiver_profile (rich agent context). Keep curated Mama/Papa roles.
    let keptRole: "father" | "mother" | null = null;
    if (data.caregiverProfileId) {
      const { data: cgRow } = await client
        .from("caregiver_profiles")
        .select("role")
        .eq("id", data.caregiverProfileId)
        .eq("family_id", admin.familyId)
        .maybeSingle();
      if (cgRow?.role === "father" || cgRow?.role === "mother") keptRole = cgRow.role;
    }
    await upsertCaregiver(data.accessToken, {
      id: data.caregiverProfileId ?? null,
      // Admin = family member (stored father/mother); Betreuer:in = external caregiver.
      role: data.role === "admin" ? (keptRole ?? "father") : "caregiver",
      displayName: data.displayName,
      preferredChannel: data.preferredChannel ?? "either",
      preferredLanguage: data.preferredLanguage ?? "de",
      commStyle: data.commStyle ?? null,
      goals: data.goals ?? null,
      responsibilities: data.responsibilities ?? [],
      quietHoursStart: data.quietHoursStart ?? null,
      quietHoursEnd: data.quietHoursEnd ?? null,
      userId: userId ?? null,
      relationshipToChild: data.relationshipToChild ?? null,
    });


    // 4. Phone fan-out — sync parent_phone_links + caregiver.linked_phone_id.
    {
      // Resolve the caregiver row we just upserted.
      let cgQuery = client
        .from("caregiver_profiles")
        .select("id, linked_phone_id")
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false);
      if (data.caregiverProfileId) {
        cgQuery = cgQuery.eq("id", data.caregiverProfileId);
      } else if (userId) {
        cgQuery = cgQuery.eq("user_id", userId);
      } else {
        cgQuery = cgQuery.eq("display_name", data.displayName).order("created_at", { ascending: false }).limit(1);
      }
      const { data: cgRow } = await cgQuery.maybeSingle();
      const caregiverId = (cgRow?.id as string | undefined) ?? null;
      const existingLinkId = (cgRow?.linked_phone_id as string | null | undefined) ?? null;

      const phone = normalizePhone(data.phoneNumber ?? null);

      if (caregiverId) {
        if (phone) {
          // Upsert link for this caregiver.
          let linkId = existingLinkId;
          if (linkId) {
            // Re-verify-on-edit: if the phone number string changed, nullify
            // verification state so the failover cron stops trusting it
            // until the user re-verifies via SMS reply.
            const { data: currentLink } = await client
              .from("parent_phone_links")
              .select("phone_e164")
              .eq("id", linkId)
              .maybeSingle();
            const phoneChanged =
              (currentLink?.phone_e164 as string | null | undefined) !== phone;
            const updatePayload: Record<string, unknown> = {
              phone_e164: phone,
              display_name: data.displayName,
              user_id: userId ?? admin.userId,
              is_deleted: false,
              updated_by: admin.userId,
            };
            if (phoneChanged) {
              updatePayload.verified_at = null;
              updatePayload.verification_code_hash = null;
              updatePayload.verification_code_expires_at = null;
              updatePayload.verification_attempts = 0;
            }
            await client
              .from("parent_phone_links")
              .update(updatePayload)
              .eq("id", linkId)
              .eq("family_id", admin.familyId);
          } else {
            // Reuse an existing soft-deleted/active row for the same number if any.
            // The number may already exist on multiple rows (legacy duplicates) —
            // pick the most recent and recycle it instead of creating yet another.
            const { data: existingRows } = await client
              .from("parent_phone_links")
              .select("id")
              .eq("family_id", admin.familyId)
              .eq("phone_e164", phone)
              .order("created_at", { ascending: false })
              .limit(1);
            const existing = (existingRows ?? [])[0];
            if (existing?.id) {
              linkId = existing.id;
              await client
                .from("parent_phone_links")
                .update({
                  is_deleted: false,
                  display_name: data.displayName,
                  user_id: userId ?? admin.userId,
                  updated_by: admin.userId,
                })
                .eq("id", linkId)
                .eq("family_id", admin.familyId);
            } else {
              const { data: inserted, error: insErr } = await client
                .from("parent_phone_links")
                .insert({
                  family_id: admin.familyId,
                  user_id: userId ?? admin.userId,
                  phone_e164: phone,
                  display_name: data.displayName,
                  created_by: admin.userId,
                  updated_by: admin.userId,
                })
                .select("id")
                .single();
              if (insErr) throw new Error("phone-insert-failed");
              linkId = inserted?.id ?? null;
            }
          }
          // Wave 4 — keep the encrypted mirror + blind index in sync with the
          // plaintext column so the eventual plaintext cutover is a no-op.
          if (linkId) {
            try {
              const { writeEncryptedParentPhone, isPiiEncryptionConfigured } = await import(
                "./pii.server"
              );
              if (isPiiEncryptionConfigured()) {
                await writeEncryptedParentPhone(linkId, phone);
              }
            } catch {
              /* encryption mirror is best-effort; never block the save */
            }
          }
          if (linkId && linkId !== existingLinkId) {

            await client
              .from("caregiver_profiles")
              .update({ linked_phone_id: linkId, updated_by: admin.userId })
              .eq("id", caregiverId)
              .eq("family_id", admin.familyId);
          }
        } else {
          // Empty phone → unlink + soft-delete any existing row.
          if (existingLinkId) {
            await client
              .from("parent_phone_links")
              .update({ is_deleted: true, updated_by: admin.userId })
              .eq("id", existingLinkId)
              .eq("family_id", admin.familyId);
            await client
              .from("caregiver_profiles")
              .update({ linked_phone_id: null, updated_by: admin.userId })
              .eq("id", caregiverId)
              .eq("family_id", admin.familyId);
          }
        }
      }
    }

    const members = await listFamilyMembers(admin.familyId, admin.userId, ROOT_ADMIN_EMAIL);
    return { members, isSuperAdmin: admin.isSuperAdmin, canCurate: canCurate(admin) };
  });

/**
 * Bucket-relative object key (what we persist today) or a legacy absolute URL.
 * `z.string().url()` would reject the key form and break every upload.
 */
const AvatarSchema = Access.extend({
  avatarUrl: z
    .string()
    .max(500)
    .regex(/^(https?:\/\/\S+|[A-Za-z0-9][A-Za-z0-9/._-]*)$/)
    .nullable(),
});

export const createAvatarUploadTicketFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    Access.extend({ mimeType: z.enum(["image/webp", "image/png", "image/jpeg"]) }).parse(d),
  )
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return createAvatarUploadTicket(admin.userId, data.mimeType);
  });

export const setMyAvatarFn = createServerFn({ method: "POST" })
  .inputValidator((d) => AvatarSchema.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await setProfileAvatar(admin.userId, data.avatarUrl);
    return { ok: true };
  });

export const createCaregiverPhotoTicketFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    Access.extend({
      caregiverProfileId: z.string().uuid(),
      mimeType: z.enum(["image/webp", "image/png", "image/jpeg"]),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (!canCurate(admin)) throw new Error("super-admin-required");
    return createCaregiverPhotoTicket(admin.familyId, data.caregiverProfileId, data.mimeType);
  });

export const setCaregiverPhotoFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    Access.extend({
      caregiverProfileId: z.string().uuid(),
      path: z.string().max(300).regex(/^[A-Za-z0-9][A-Za-z0-9/._-]*$/),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (!canCurate(admin)) throw new Error("super-admin-required");
    await setCaregiverPhoto(admin.familyId, data.caregiverProfileId, data.path);
    return { ok: true };
  });
