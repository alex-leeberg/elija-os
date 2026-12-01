/**
 * Phase 9.1 — Caregiver profiles (server-only).
 *
 * Per-parent context blocks the proactive Bear uses to decide
 * who to address, how, and when. Family-scoped, RLS-protected.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import {
  isPiiEncryptionConfigured,
  readEncryptedEmergencyContact,
  writeEncryptedEmergencyContact,
} from "./pii.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

export type CaregiverRole = "father" | "mother" | "caregiver" | "other";
export type PreferredChannel = "web" | "sms" | "either";
export type PreferredLanguage = "de" | "en";

export type CaregiverProfile = {
  id: string;
  familyId: string;
  userId: string | null;
  linkedPhoneId: string | null;
  role: CaregiverRole;
  displayName: string;
  pronouns: string | null;
  timezone: string;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  preferredChannel: PreferredChannel;
  preferredLanguage: PreferredLanguage;
  commStyle: string | null;
  responsibilities: string[];
  goals: string | null;
  escalationPriority: number;
  isActive: boolean;
  relationshipToChild: string | null;
  createdAt: string;
};

function rowToProfile(row: any): CaregiverProfile {
  return {
    id: row.id,
    familyId: row.family_id,
    userId: row.user_id ?? null,
    linkedPhoneId: row.linked_phone_id ?? null,
    role: row.role,
    displayName: row.display_name,
    pronouns: row.pronouns ?? null,
    timezone: row.timezone,
    quietHoursStart: row.quiet_hours_start ?? null,
    quietHoursEnd: row.quiet_hours_end ?? null,
    preferredChannel: row.preferred_channel,
    preferredLanguage: row.preferred_language,
    commStyle: row.comm_style ?? null,
    responsibilities: row.responsibilities ?? [],
    goals: row.goals ?? null,
    escalationPriority: row.escalation_priority ?? 100,
    isActive: row.is_active ?? true,
    relationshipToChild: row.relationship_to_child ?? null,
    createdAt: row.created_at,
  };
}

const COLUMNS =
  "id, family_id, user_id, linked_phone_id, role, display_name, pronouns, timezone, " +
  "quiet_hours_start, quiet_hours_end, preferred_channel, preferred_language, comm_style, " +
  "responsibilities, goals, escalation_priority, is_active, relationship_to_child, created_at";

export async function listCaregivers(familyId: string): Promise<CaregiverProfile[]> {
  const { data } = await (supabaseAdmin as any)
    .from("caregiver_profiles")
    .select(COLUMNS)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("escalation_priority", { ascending: true })
    .order("created_at", { ascending: true });
  return ((data ?? []) as any[]).map(rowToProfile);
}

export async function getCaregiverByPhoneE164(phoneE164: string): Promise<CaregiverProfile | null> {
  const client = supabaseAdmin as any;
  const { data: links } = await client
    .from("parent_phone_links")
    .select("id, family_id, created_at")
    .eq("phone_e164", phoneE164)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false })
    .limit(1);
  const link = (links ?? [])[0];
  if (!link?.id) return null;
  const { data } = await client
    .from("caregiver_profiles")
    .select(COLUMNS)
    .eq("family_id", link.family_id)
    .eq("linked_phone_id", link.id)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? rowToProfile(data) : null;
}

export async function getCaregiverByUserId(
  familyId: string,
  userId: string,
): Promise<CaregiverProfile | null> {
  const { data } = await (supabaseAdmin as any)
    .from("caregiver_profiles")
    .select(COLUMNS)
    .eq("family_id", familyId)
    .eq("user_id", userId)
    .eq("is_deleted", false)
    .maybeSingle();
  return data ? rowToProfile(data) : null;
}

export type CaregiverUpsertInput = {
  id?: string | null;
  role: CaregiverRole;
  displayName: string;
  pronouns?: string | null;
  timezone?: string;
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
  preferredChannel?: PreferredChannel;
  preferredLanguage?: PreferredLanguage;
  commStyle?: string | null;
  responsibilities?: string[];
  goals?: string | null;
  escalationPriority?: number;
  linkedPhoneId?: string | null;
  userId?: string | null;
  isActive?: boolean;
  relationshipToChild?: string | null;
  /**
   * Free-form emergency contact (name + number). Never stored as plaintext:
   * it is written to `caregiver_profiles.emergency_contact_enc` via pgcrypto
   * and can only be read back through `readEncryptedEmergencyContact`.
   */
  emergencyContact?: string | null;
};

export async function upsertCaregiver(
  accessToken: string,
  input: CaregiverUpsertInput,
): Promise<CaregiverProfile[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  // PATCH semantics: some callers (family-member sync) only send a subset of
  // fields. Without merging against the stored row, everything they omit gets
  // silently wiped — that class of bug once emptied the child profile.
  let existing: CaregiverProfile | null = null;
  if (input.id) {
    existing =
      (await listCaregivers(admin.familyId)).find((c) => c.id === input.id) ?? null;
  }
  /** `undefined` in the input keeps the stored value; explicit null/"" clears. */
  const keep = <I, O>(raw: I | undefined, map: (v: I) => O, prev: O | undefined, fallback: O): O =>
    raw === undefined ? ((prev ?? fallback) as O) : map(raw);
  const text = (max: number) => (v: string | null) => (v?.trim()?.slice(0, max) || null);

  const payload: Record<string, unknown> = {
    family_id: admin.familyId,
    role: input.role,
    display_name: input.displayName.trim().slice(0, 80) || "Caregiver",
    pronouns: keep(input.pronouns, text(80), existing?.pronouns, null),
    timezone: keep(input.timezone, (v) => v.trim() || "Europe/Berlin", existing?.timezone, "Europe/Berlin"),
    quiet_hours_start: keep(input.quietHoursStart, (v) => v || null, existing?.quietHoursStart, null),
    quiet_hours_end: keep(input.quietHoursEnd, (v) => v || null, existing?.quietHoursEnd, null),
    preferred_channel: keep(input.preferredChannel, (v) => v, existing?.preferredChannel, "either"),
    preferred_language: keep(input.preferredLanguage, (v) => v, existing?.preferredLanguage, "de"),
    comm_style: keep(input.commStyle, text(1000), existing?.commStyle, null),
    responsibilities: keep(
      input.responsibilities,
      (v) => v.map((s) => s.trim()).filter(Boolean).slice(0, 20),
      existing?.responsibilities,
      [] as string[],
    ),
    goals: keep(input.goals, text(1000), existing?.goals, null),
    escalation_priority: Math.max(
      1,
      Math.min(999, keep(input.escalationPriority, (v) => v, existing?.escalationPriority, 100)),
    ),
    linked_phone_id: keep(input.linkedPhoneId, (v) => v, existing?.linkedPhoneId, null),
    user_id: keep(input.userId, (v) => v, existing?.userId, null),
    is_active: keep(input.isActive, (v) => v, existing?.isActive, true),
    relationship_to_child: keep(
      input.relationshipToChild,
      text(80),
      existing?.relationshipToChild,
      null,
    ),

    is_deleted: false,
    updated_by: admin.userId,
  };


  const emergencyContact =
    typeof input.emergencyContact === "string" ? input.emergencyContact.trim().slice(0, 500) : null;
  let targetId = input.id ?? null;

  if (input.id) {
    const { error } = await client
      .from("caregiver_profiles")
      .update(payload)
      .eq("id", input.id)
      .eq("family_id", admin.familyId);
    if (error) throw new Error("caregiver-update-failed");
  } else {
    const { data: inserted, error } = await client
      .from("caregiver_profiles")
      .insert({ ...payload, created_by: admin.userId })
      .select("id")
      .maybeSingle();
    if (error) throw new Error("caregiver-insert-failed");
    targetId = inserted?.id ?? null;
  }

  if (emergencyContact && targetId && isPiiEncryptionConfigured()) {
    await writeEncryptedEmergencyContact(targetId, emergencyContact);
  }

  const result = await listCaregivers(admin.familyId);

  // Audit trail (same rule as the child profile): every profile write records
  // before/after so a field loss is recoverable without a backup.
  try {
    const { buildProfileAuditRow } = await import("./profileAudit");
    const after = targetId ? (result.find((c) => c.id === targetId) ?? null) : null;
    await client.from("audit_events").insert(
      buildProfileAuditRow({
        familyId: admin.familyId,
        actorUserId: admin.userId,
        table: "caregiver_profiles",
        entityId: targetId,
        before: existing as unknown as Record<string, unknown> | null,
        after: after as unknown as Record<string, unknown> | null,
      }),
    );
  } catch (err) {
    console.error("[caregiverProfiles] audit insert failed", err);
  }

  return result;
}



export async function softDeleteCaregiver(
  accessToken: string,
  id: string,
): Promise<CaregiverProfile[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("caregiver_profiles")
    .update({ is_deleted: true, updated_by: admin.userId })
    .eq("id", id)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("caregiver-delete-failed");
  return listCaregivers(admin.familyId);
}

// =============================================================================
// Identity-aware prompt block — used by composeSystemPrompt
// =============================================================================

function isInQuietHours(profile: CaregiverProfile, nowUtc: Date): boolean {
  if (!profile.quietHoursStart || !profile.quietHoursEnd) return false;
  // Cheap: compute local hour using Intl rather than full TZ math.
  let localHour = 0;
  let localMin = 0;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: profile.timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(nowUtc);
    localHour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    localMin = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  } catch {
    return false;
  }
  const minutesNow = localHour * 60 + localMin;
  const [sh, sm] = profile.quietHoursStart.split(":").map((n) => Number(n));
  const [eh, em] = profile.quietHoursEnd.split(":").map((n) => Number(n));
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start === end) return false;
  if (start < end) return minutesNow >= start && minutesNow < end;
  // wraps midnight
  return minutesNow >= start || minutesNow < end;
}

export function buildCaregiverPromptBlock(profile: CaregiverProfile | null): string {
  if (!profile) return "";
  const quiet = isInQuietHours(profile, new Date());
  const lines: string[] = [
    "# CAREGIVER",
    `Talking to: ${profile.displayName} (${profile.role})${profile.relationshipToChild ? ` · Relationship to the child: ${profile.relationshipToChild}` : ""}${profile.pronouns ? ` · ${profile.pronouns}` : ""}`,
    `Local timezone: ${profile.timezone} · Quiet hours now: ${quiet ? "YES" : "no"}`,
    `Preferred channel: ${profile.preferredChannel} · Language: ${profile.preferredLanguage}`,
  ];
  if (profile.commStyle) lines.push(`Comm style: ${profile.commStyle}`);
  if (profile.responsibilities.length)
    lines.push(`Responsibilities: ${profile.responsibilities.join(", ")}`);
  if (profile.goals) lines.push(`Personal goals: ${profile.goals}`);
  lines.push("---");
  return lines.join("\n") + "\n";
}

export { isInQuietHours };

/**
 * Wave 5.1 · Batch C — read back the encrypted emergency contact.
 *
 * Server-side only, and only for an admin/caregiver of the owning family:
 * the value never travels in the ordinary `listCaregivers` payload (which
 * also feeds non-admin surfaces), it is fetched on demand when an
 * authorised user opens the caregiver editor.
 */
export async function getCaregiverEmergencyContact(
  accessToken: string,
  caregiverId: string,
): Promise<{ emergencyContact: string | null; available: boolean }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (admin.role !== "admin" && admin.role !== "caregiver") {
    throw new Error("caregiver-role-required");
  }

  const { data } = await (supabaseAdmin as any)
    .from("caregiver_profiles")
    .select("id")
    .eq("id", caregiverId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!data?.id) throw new Error("caregiver-not-found");

  if (!isPiiEncryptionConfigured()) return { emergencyContact: null, available: false };
  return {
    emergencyContact: await readEncryptedEmergencyContact(caregiverId),
    available: true,
  };
}
