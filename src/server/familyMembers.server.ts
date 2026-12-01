/**
 * Phase 9.11 — Unified Family Member identity (server-only).
 *
 * Read-side aggregation that joins:
 *  - `family_invites`     (the email allow-list)
 *  - `user_roles`         (admin / caregiver app role per family)
 *  - `profiles`           (display name + avatar)
 *  - `caregiver_profiles` (rich agent context: comm style, goals, quiet hours…)
 *
 * Each "member" is keyed by EMAIL (the stable identity in this app); when a
 * linked auth user exists we surface their userId/profile/role, otherwise we
 * surface the pending invite. The caregiver_profile row provides the AI
 * context block — we link via accepted user_id when possible.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { storageObjectKeyFromUrl } from "@elija-os/core/images/storagePath";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { normalizeAdminEmail } from "./plannerSync.server";
import { sortFamilyMembers } from "@elija-os/core/demo/familyCuration";
import { DEMO_MASTER_FAMILY_ID, DEMO_SANDBOX_FAMILY_ID, DEMO_VIEWER_EMAIL } from "@/lib/demo/sandboxPolicy";

export type FamilyMemberRole = "admin" | "caregiver";

export type FamilyMember = {
  /** Stable key — invite.id when present, else caregiver-only id. */
  key: string;
  email: string | null;
  inviteId: string | null;
  inviteStatus: "active" | "pending" | "revoked" | null;
  isRootAdmin: boolean;
  role: FamilyMemberRole;
  userId: string | null;
  displayName: string;
  avatarUrl: string | null;
  caregiverProfileId: string | null;
  preferredChannel: "web" | "sms" | "either" | null;
  preferredLanguage: "de" | "en" | null;
  commStyle: string | null;
  goals: string | null;
  responsibilities: string[];
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  phoneNumber: string | null;
  linkedPhoneId: string | null;
  phoneVerifiedAt: string | null;
  relationshipToChild: string | null;
  isSelf: boolean;
  /** Curated parent persona (demo Mama/Papa). */
  parentRole: "father" | "mother" | null;
};

export async function listFamilyMembers(
  familyId: string,
  currentUserId: string,
  rootAdminEmail: string,
): Promise<FamilyMember[]> {
  const client = supabaseAdmin as any;
  const [{ data: invites }, { data: roles }, { data: caregivers }] = await Promise.all([
    client
      .from("family_invites")
      .select("id, email, role, accepted_by, accepted_at, revoked_at, created_at")
      .eq("family_id", familyId)
      .eq("is_deleted", false)
      .order("created_at", { ascending: true }),
    client
      .from("user_roles")
      .select("user_id, role")
      .eq("family_id", familyId)
      .eq("is_deleted", false),
    client
      .from("caregiver_profiles")
      .select(
        "id, user_id, linked_phone_id, role, display_name, preferred_channel, preferred_language, comm_style, goals, responsibilities, quiet_hours_start, quiet_hours_end, relationship_to_child, metadata",
      )
      .eq("family_id", familyId)
      .eq("is_deleted", false),
  ]);

  // Demo pair: the shared visitor account is a technical identity; visitors
  // appear as the curated "Papa" family member instead.
  const isDemo = familyId === DEMO_MASTER_FAMILY_ID || familyId === DEMO_SANDBOX_FAMILY_ID;
  const inviteRows = ((invites ?? []) as any[]).filter(
    (i) => !isDemo || normalizeAdminEmail(i.email) !== normalizeAdminEmail(DEMO_VIEWER_EMAIL),
  );
  const roleByUser = new Map<string, FamilyMemberRole>();
  for (const r of (roles ?? []) as any[]) {
    if (r.role === "admin" || r.role === "caregiver") roleByUser.set(r.user_id, r.role);
  }

  const acceptedUserIds = inviteRows
    .map((i) => i.accepted_by)
    .filter(Boolean) as string[];
  const { data: profiles } = acceptedUserIds.length
    ? await client.from("profiles").select("id, display_name, avatar_url").in("id", acceptedUserIds)
    : { data: [] };
  const profileById = new Map(((profiles ?? []) as any[]).map((p) => [p.id, p]));

  const caregiverByUser = new Map<string, any>();
  const caregiversWithoutUser: any[] = [];
  for (const c of (caregivers ?? []) as any[]) {
    if (c.user_id) caregiverByUser.set(c.user_id, c);
    else caregiversWithoutUser.push(c);
  }

  // Phone numbers — keyed by caregiver_profile.linked_phone_id.
  const { data: phoneLinks } = await client
    .from("parent_phone_links")
    .select("id, phone_e164, verified_at")
    .eq("family_id", familyId)
    .eq("is_deleted", false);
  type PhoneRow = { id: string; phone_e164: string; verified_at: string | null };
  const phoneById = new Map<string, PhoneRow>(
    ((phoneLinks ?? []) as PhoneRow[]).map((p) => [p.id, p]),
  );
  const phoneFor = (cg: any): string | null => {
    if (!cg?.linked_phone_id) return null;
    return phoneById.get(cg.linked_phone_id)?.phone_e164 ?? null;
  };
  const verifiedAtFor = (cg: any): string | null => {
    if (!cg?.linked_phone_id) return null;
    return phoneById.get(cg.linked_phone_id)?.verified_at ?? null;
  };

  const members: FamilyMember[] = inviteRows.map((invite) => {
    const userId = (invite.accepted_by as string | null) ?? null;
    const profile = userId ? profileById.get(userId) : null;
    const cg = userId ? caregiverByUser.get(userId) : null;
    const status = invite.revoked_at
      ? "revoked"
      : invite.accepted_at
        ? "active"
        : "pending";
    return {
      key: invite.id,
      email: invite.email,
      inviteId: invite.id,
      inviteStatus: status as FamilyMember["inviteStatus"],
      isRootAdmin: normalizeAdminEmail(invite.email) === rootAdminEmail,
      role: (userId && roleByUser.get(userId)) || (invite.role as FamilyMemberRole),
      userId,
      displayName:
        (profile?.display_name as string | undefined) ||
        (cg?.display_name as string | undefined) ||
        invite.email,
      avatarUrl: (profile?.avatar_url as string | null | undefined) ?? null,
      caregiverProfileId: cg?.id ?? null,
      preferredChannel: cg?.preferred_channel ?? null,
      preferredLanguage: cg?.preferred_language ?? null,
      commStyle: cg?.comm_style ?? null,
      goals: cg?.goals ?? null,
      responsibilities: (cg?.responsibilities ?? []) as string[],
      quietHoursStart: cg?.quiet_hours_start ?? null,
      quietHoursEnd: cg?.quiet_hours_end ?? null,
      phoneNumber: phoneFor(cg),
      linkedPhoneId: (cg?.linked_phone_id as string | null) ?? null,
      phoneVerifiedAt: verifiedAtFor(cg),
      relationshipToChild: (cg?.relationship_to_child as string | null) ?? null,
      isSelf: userId === currentUserId,
      parentRole: cg?.role === "father" || cg?.role === "mother" ? cg.role : null,
    };
  });

  // Fold in caregivers that have no invite + no linked user (SMS-only contacts).
  for (const c of caregiversWithoutUser) {
    members.push({
      key: `cg:${c.id}`,
      email: null,
      inviteId: null,
      inviteStatus: null,
      isRootAdmin: false,
      role: c.role === "father" || c.role === "mother" ? "admin" : "caregiver",
      userId: null,
      displayName: c.display_name ?? "Caregiver",
      avatarUrl: typeof c.metadata?.photo_path === "string" ? c.metadata.photo_path : null,
      caregiverProfileId: c.id,
      preferredChannel: c.preferred_channel ?? "sms",
      preferredLanguage: c.preferred_language ?? "de",
      commStyle: c.comm_style ?? null,
      goals: c.goals ?? null,
      responsibilities: (c.responsibilities ?? []) as string[],
      quietHoursStart: c.quiet_hours_start ?? null,
      quietHoursEnd: c.quiet_hours_end ?? null,
      phoneNumber: phoneFor(c),
      linkedPhoneId: (c.linked_phone_id as string | null) ?? null,
      phoneVerifiedAt: verifiedAtFor(c),
      relationshipToChild: (c.relationship_to_child as string | null) ?? null,
      isSelf: false,
      parentRole: c.role === "father" || c.role === "mother" ? c.role : null,
    });
  }

  // Avatars live in a PRIVATE bucket (member photos are personal data), so
  // every stored path is resolved to a short-lived signed URL at read time.
  // Legacy rows still hold absolute public URLs; those pass through unchanged.
  await Promise.all(
    members.map(async (member) => {
      member.avatarUrl = await resolveAvatarUrl(member.avatarUrl);
    }),
  );

  return sortFamilyMembers(members);
}

// =============================================================================
// Avatar storage — private bucket, owner-scoped folders (`<user-id>/<file>`)
// =============================================================================

export const AVATAR_BUCKET = "avatars";
/** Signed-URL lifetime for avatars; refreshed on every members read. */
const AVATAR_URL_TTL_SECONDS = 60 * 60;

/**
 * Resolve a stored avatar reference to a displayable URL.
 *
 * Three shapes exist in the wild:
 *  - bucket-relative path (what we write today) → short-lived signed URL,
 *  - legacy absolute URL into our own (now private) `avatars` bucket → the key
 *    is recovered and re-signed, otherwise the image would 404/400,
 *  - a genuinely external URL (Google profile photo) or data: URI → unchanged.
 */
export async function resolveAvatarUrl(ref: string | null): Promise<string | null> {
  if (!ref) return null;
  if (ref.startsWith("data:")) return ref;

  const legacyKey = storageObjectKeyFromUrl(ref, AVATAR_BUCKET);
  const objectKey = legacyKey ?? (/^https?:\/\//i.test(ref) ? null : ref.replace(/^\/+/, ""));
  if (!objectKey) return ref;

  const { data } = await supabaseAdmin.storage
    .from(AVATAR_BUCKET)
    .createSignedUrl(objectKey, AVATAR_URL_TTL_SECONDS);
  return data?.signedUrl ?? null;
}

/**
 * Mint a scoped signed upload URL for the caller's own avatar.
 *
 * The object key is chosen SERVER-side (`<user-id>/<uuid>.<ext>`) so a caller
 * can never write outside its own owner-scoped folder — the same contract the
 * CMS and symbol uploads already use.
 */
export async function createAvatarUploadTicket(userId: string, mimeType: string) {
  const extension =
    mimeType === "image/png" ? "png" : mimeType === "image/jpeg" ? "jpg" : "webp";
  const objectPath = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { data, error } = await supabaseAdmin.storage
    .from(AVATAR_BUCKET)
    .createSignedUploadUrl(objectPath, { upsert: false });
  if (error || !data) throw new Error("avatar-upload-url-failed");
  return { storagePath: objectPath, token: data.token };
}

export async function setProfileAvatar(userId: string, avatarUrl: string | null) {
  const client = supabaseAdmin as any;

  // Replacing a photo must not orphan the previous object in the private
  // bucket — one object per photo change would accumulate forever.
  const { data: previous } = await client
    .from("profiles")
    .select("avatar_url")
    .eq("id", userId)
    .maybeSingle();
  const previousRef = (previous?.avatar_url as string | null) ?? null;

  const { error } = await client
    .from("profiles")
    .update({ avatar_url: avatarUrl, updated_by: userId })
    .eq("id", userId);
  if (error) throw new Error("avatar-update-failed");

  if (previousRef && previousRef !== avatarUrl) {
    const previousKey =
      storageObjectKeyFromUrl(previousRef, AVATAR_BUCKET) ??
      (/^https?:\/\/|^data:/i.test(previousRef) ? null : previousRef.replace(/^\/+/, ""));
    // Only ever remove keys inside this user's own folder; ignore failures.
    if (previousKey && previousKey.split("/")[0] === userId) {
      await supabaseAdmin.storage.from(AVATAR_BUCKET).remove([previousKey]);
    }
  }
}


/** Photo for a family member without an own account (e.g. demo Mama/Papa). */
export async function createCaregiverPhotoTicket(familyId: string, caregiverId: string, mimeType: string) {
  await caregiverInFamily(familyId, caregiverId);
  const extension = mimeType === "image/png" ? "png" : mimeType === "image/jpeg" ? "jpg" : "webp";
  const objectPath = `${familyId}/caregiver-${caregiverId}-${crypto.randomUUID()}.${extension}`;
  const { data, error } = await supabaseAdmin.storage
    .from(AVATAR_BUCKET)
    .createSignedUploadUrl(objectPath, { upsert: false });
  if (error || !data) throw new Error("avatar-upload-url-failed");
  return { storagePath: objectPath, token: data.token };
}

async function caregiverInFamily(familyId: string, caregiverId: string) {
  const { data } = await (supabaseAdmin as any)
    .from("caregiver_profiles")
    .select("id, metadata")
    .eq("id", caregiverId)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!data) throw new Error("caregiver-not-found");
  return data as { id: string; metadata: Record<string, unknown> | null };
}

export async function setCaregiverPhoto(familyId: string, caregiverId: string, path: string) {
  const row = await caregiverInFamily(familyId, caregiverId);
  // Only keys minted for this caregiver in this family's folder are accepted.
  if (!path.startsWith(`${familyId}/caregiver-${caregiverId}-`)) throw new Error("avatar-path-forbidden");
  const previous = row.metadata?.["photo_path"];
  const { error } = await (supabaseAdmin as any)
    .from("caregiver_profiles")
    .update({ metadata: { ...(row.metadata ?? {}), photo_path: path } })
    .eq("id", caregiverId)
    .eq("family_id", familyId);
  if (error) throw new Error("avatar-update-failed");
  if (typeof previous === "string" && previous !== path && previous.startsWith(`${familyId}/`)) {
    await supabaseAdmin.storage.from(AVATAR_BUCKET).remove([previous]);
  }
}
