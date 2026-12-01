import { createHash } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import {
  getVerifiedAdminFamily,
  normalizeAdminEmail,
  ROOT_ADMIN_EMAIL,
} from "./plannerSync.server";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";

type AppRole = "admin" | "caregiver";

type TeamInviteRow = {
  id: string;
  email: string;
  role: AppRole;
  accepted_by: string | null;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function requireAdmin(role: AppRole) {
  if (role !== "admin") throw new Error("admin-role-required");
}

function toAppRole(role: string): AppRole {
  return role === "admin" ? "admin" : "caregiver";
}

async function logSettingsAudit(
  familyId: string,
  userId: string,
  action: string,
  entityTable: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {},
) {
  const auditClient = supabaseAdmin as any;
  await auditClient.from("audit_events").insert({
    family_id: familyId,
    actor_user_id: userId,
    action,
    entity_table: entityTable,
    entity_id: entityId,
    metadata,
  });
}

export async function verifyAdminAccess(accessToken: string) {
  // Gate check only — the read-only demo viewer must pass so the public
  // surface can render the real shell. Writes stay on the strict path.
  const admin = await getVerifiedAdminFamily(accessToken);
  return {
    ok: true,
    currentUser: {
      id: admin.userId,
      email: admin.email,
      displayName: admin.displayName,
      role: admin.role,
      isSuperAdmin: admin.isSuperAdmin,
      isFounder: admin.isFounder,
      tier: admin.tier,
    },
    familyId: admin.familyId,
  };
}

export async function getAdminSettingsState(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const inviteClient = supabaseAdmin as any;

  const [{ data: family }, { data: device }, { data: invites }, { data: aiCore }] =
    await Promise.all([
      supabaseAdmin.from("families").select("id, name").eq("id", admin.familyId).maybeSingle(),
      supabaseAdmin
        .from("elija_devices")
        .select("id, device_name, updated_at")
        .eq("family_id", admin.familyId)
        .eq("is_active", true)
        .eq("is_deleted", false)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      inviteClient
        .from("family_invites")
        .select("id, email, role, accepted_by, accepted_at, revoked_at, created_at")
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        .order("created_at", { ascending: true }),
      (supabaseAdmin as any)
        .from("ai_core_identity")
        .select("name")
        .eq("family_id", admin.familyId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  const inviteRows = (invites ?? []) as TeamInviteRow[];
  const acceptedIds = [...new Set(inviteRows.map((invite) => invite.accepted_by).filter(Boolean))] as string[];
  const { data: profiles } = acceptedIds.length
    ? await supabaseAdmin.from("profiles").select("id, display_name").in("id", acceptedIds)
    : { data: [] };
  const profileNameById = new Map((profiles ?? []).map((profile) => [profile.id, profile.display_name]));

  return {
    ok: true,
    currentUser: {
      id: admin.userId,
      email: admin.email,
      displayName: admin.displayName,
      role: admin.role,
      isSuperAdmin: admin.isSuperAdmin,
      isFounder: admin.isFounder,
      tier: admin.tier,
    },
    family: { id: admin.familyId, name: family?.name ?? "Elija Familie" },
    aiName: (aiCore?.name as string | undefined) ?? "ElijaOS AI",
    
    device: device
      ? { id: device.id, deviceName: device.device_name, pinLastUpdatedAt: device.updated_at }
      : null,
    team: inviteRows.map((invite) => ({
      id: invite.id,
      email: invite.email,
      role: invite.role,
      status: invite.revoked_at ? "revoked" : invite.accepted_at ? "active" : "pending",
      displayName: invite.accepted_by ? profileNameById.get(invite.accepted_by) ?? null : null,
      acceptedAt: invite.accepted_at,
      createdAt: invite.created_at,
      isRootAdmin: normalizeAdminEmail(invite.email) === ROOT_ADMIN_EMAIL,
    })),
  };
}

export async function updateElijaDevicePin(accessToken: string, pin: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  requireAdmin(toAppRole(admin.role));

  const { data: device, error } = await supabaseAdmin
    .from("elija_devices")
    .update({ pin_hash: sha256(pin), updated_by: admin.userId })
    .eq("family_id", admin.familyId)
    .eq("is_active", true)
    .eq("is_deleted", false)
    .select("id")
    .limit(1)
    .maybeSingle();

  if (error || !device) throw new Error("device-pin-update-failed");

  await supabaseAdmin
    .from("device_sessions")
    .update({ is_deleted: true, expires_at: new Date().toISOString() })
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);

  await logSettingsAudit(admin.familyId, admin.userId, "device_pin_changed", "elija_devices", device.id);
  return getAdminSettingsState(accessToken);
}

export async function addFamilyInvite(accessToken: string, input: { email: string; role: AppRole }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSandboxAllowed(admin.familyId, "family-invite");
  const inviteClient = supabaseAdmin as any;
  if (!admin.isSuperAdmin) throw new Error("super-admin-required");
  const email = normalizeAdminEmail(input.email);
  const role = input.role === "admin" ? "admin" : "caregiver";

  const { data: existing } = await inviteClient
    .from("family_invites")
    .select("id")
    .eq("family_id", admin.familyId)
    .ilike("email", email)
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await inviteClient
      .from("family_invites")
      .update({ email, role, revoked_at: null, is_deleted: false, updated_by: admin.userId })
      .eq("id", existing.id)
      .eq("family_id", admin.familyId);
    if (error) throw new Error("family-invite-update-failed");
    await logSettingsAudit(admin.familyId, admin.userId, "family_invite_updated", "family_invites", existing.id, { email, role });
  } else {
    const { data, error } = await inviteClient
      .from("family_invites")
      .insert({
        family_id: admin.familyId,
        email,
        role,
        invited_by: admin.userId,
        created_by: admin.userId,
        updated_by: admin.userId,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error("family-invite-create-failed");
    await logSettingsAudit(admin.familyId, admin.userId, "family_invite_created", "family_invites", data.id, { email, role });
  }

  return getAdminSettingsState(accessToken);
}

export async function removeFamilyInvite(accessToken: string, inviteId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSandboxAllowed(admin.familyId, "family-invite");
  const inviteClient = supabaseAdmin as any;
  if (!admin.isSuperAdmin) throw new Error("super-admin-required");

  const { data: invite } = await inviteClient
    .from("family_invites")
    .select("id, email, role, accepted_by")
    .eq("id", inviteId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!invite) throw new Error("family-invite-not-found");

  if (normalizeAdminEmail(invite.email) === ROOT_ADMIN_EMAIL) throw new Error("cannot-remove-root-admin");
  if (invite.accepted_by === admin.userId) throw new Error("cannot-remove-self");

  if (invite.role === "admin" && invite.accepted_by) {
    const { count } = await supabaseAdmin
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("family_id", admin.familyId)
      .eq("role", "admin")
      .eq("is_deleted", false);
    if ((count ?? 0) <= 1) throw new Error("cannot-remove-last-admin");
  }

  const revokedAt = new Date().toISOString();
  const { error } = await inviteClient
    .from("family_invites")
    .update({ revoked_at: revokedAt, is_deleted: true, updated_by: admin.userId })
    .eq("id", invite.id)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("family-invite-remove-failed");

  if (invite.accepted_by) {
    await supabaseAdmin
      .from("user_roles")
      .update({ is_deleted: true, updated_by: admin.userId })
      .eq("family_id", admin.familyId)
      .eq("user_id", invite.accepted_by);
  }

  await logSettingsAudit(admin.familyId, admin.userId, "family_invite_removed", "family_invites", invite.id, { email: invite.email });
  return getAdminSettingsState(accessToken);
}
