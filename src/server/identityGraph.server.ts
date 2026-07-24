/**
 * Phase 9.5 — Caregiver identity graph (server-only).
 *
 * Joins caregiver_profiles + user_roles + parent_phone_links + profiles into a
 * single canonical view the agent (and admin UI) can use to know exactly
 * "who" each person is, what links they have, and what's missing.
 *
 * Also: ensure that every parent_phone_link has a backing caregiver_profile
 * stub so the SMS inbound webhook can always resolve a profile.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { listCaregivers, type CaregiverProfile } from "./caregiverProfiles.server";

export type IdentityNode = {
  caregiverId: string;
  displayName: string;
  role: CaregiverProfile["role"];
  preferredChannel: CaregiverProfile["preferredChannel"];
  preferredLanguage: CaregiverProfile["preferredLanguage"];
  // links
  hasUserAccount: boolean;
  userId: string | null;
  userEmail: string | null;
  appRole: "admin" | "caregiver" | null;
  hasPhone: boolean;
  phoneE164: string | null;
  // status
  isStub: boolean;
  completeness: number; // 0..1
};

export type IdentityGraph = {
  familyId: string;
  nodes: IdentityNode[];
  unlinkedPhones: Array<{ id: string; phoneE164: string; displayName: string | null }>;
};

function scoreCompleteness(p: CaregiverProfile, hasUser: boolean, hasPhone: boolean): number {
  let s = 0;
  if (p.displayName) s += 1;
  if (p.commStyle) s += 1;
  if (p.responsibilities.length) s += 1;
  if (p.goals) s += 1;
  if (hasUser) s += 1;
  if (hasPhone) s += 1;
  return Math.min(1, s / 6);
}

export async function getCaregiverIdentityGraph(familyId: string): Promise<IdentityGraph> {
  const client = supabaseAdmin as any;
  const caregivers = await listCaregivers(familyId);

  const userIds = caregivers.map((c) => c.userId).filter(Boolean) as string[];
  const phoneIds = caregivers.map((c) => c.linkedPhoneId).filter(Boolean) as string[];

  const [{ data: roles }, { data: profiles }, { data: phones }, { data: allPhones }] =
    await Promise.all([
      userIds.length
        ? client
            .from("user_roles")
            .select("user_id, role")
            .eq("family_id", familyId)
            .in("user_id", userIds)
            .eq("is_deleted", false)
        : Promise.resolve({ data: [] }),
      userIds.length
        ? client.from("profiles").select("id, display_name").in("id", userIds)
        : Promise.resolve({ data: [] }),
      phoneIds.length
        ? client
            .from("parent_phone_links")
            .select("id, phone_e164, display_name")
            .in("id", phoneIds)
            .eq("is_deleted", false)
        : Promise.resolve({ data: [] }),
      client
        .from("parent_phone_links")
        .select("id, phone_e164, display_name")
        .eq("family_id", familyId)
        .eq("is_deleted", false),
    ]);

  const roleByUser = new Map<string, "admin" | "caregiver">();
  for (const r of (roles ?? []) as any[]) {
    if (r.role === "admin" || r.role === "caregiver") roleByUser.set(r.user_id, r.role);
  }
  const profileById = new Map<string, string | null>();
  for (const p of (profiles ?? []) as any[]) profileById.set(p.id, p.display_name ?? null);

  const phoneById = new Map<string, { e164: string; name: string | null }>();
  for (const p of (phones ?? []) as any[])
    phoneById.set(p.id, { e164: p.phone_e164, name: p.display_name ?? null });

  const linkedPhoneIds = new Set(phoneIds);
  const unlinkedPhones = ((allPhones ?? []) as any[])
    .filter((p) => !linkedPhoneIds.has(p.id))
    .map((p) => ({ id: p.id, phoneE164: p.phone_e164, displayName: p.display_name ?? null }));

  // We expose the user's email via auth (cheap fan-out)
  const emailByUser = new Map<string, string | null>();
  for (const uid of userIds) {
    try {
      const { data } = await supabaseAdmin.auth.admin.getUserById(uid);
      emailByUser.set(uid, data.user?.email ?? null);
    } catch {
      emailByUser.set(uid, null);
    }
  }

  const nodes: IdentityNode[] = caregivers.map((c) => {
    const hasUser = !!c.userId && roleByUser.has(c.userId);
    const hasPhone = !!c.linkedPhoneId && phoneById.has(c.linkedPhoneId);
    const phone = c.linkedPhoneId ? phoneById.get(c.linkedPhoneId) : null;
    const isStub =
      !c.commStyle && !c.responsibilities.length && !c.goals && !c.userId;
    return {
      caregiverId: c.id,
      displayName: c.displayName,
      role: c.role,
      preferredChannel: c.preferredChannel,
      preferredLanguage: c.preferredLanguage,
      hasUserAccount: hasUser,
      userId: c.userId,
      userEmail: c.userId ? emailByUser.get(c.userId) ?? null : null,
      appRole: c.userId ? roleByUser.get(c.userId) ?? null : null,
      hasPhone,
      phoneE164: phone?.e164 ?? null,
      isStub,
      completeness: scoreCompleteness(c, hasUser, hasPhone),
    };
  });

  return { familyId, nodes, unlinkedPhones };
}

/**
 * Ensure every active phone link has a caregiver_profile stub. Returns the
 * number of stubs created. Idempotent.
 */
export async function ensureCaregiverStubsForPhones(familyId: string): Promise<number> {
  const client = supabaseAdmin as any;
  const { data: phones } = await client
    .from("parent_phone_links")
    .select("id, phone_e164, display_name")
    .eq("family_id", familyId)
    .eq("is_deleted", false);
  const phoneRows = (phones ?? []) as Array<{
    id: string;
    phone_e164: string;
    display_name: string | null;
  }>;
  if (!phoneRows.length) return 0;

  const { data: existing } = await client
    .from("caregiver_profiles")
    .select("linked_phone_id")
    .eq("family_id", familyId)
    .eq("is_deleted", false);
  const linkedSet = new Set(
    ((existing ?? []) as any[]).map((r) => r.linked_phone_id).filter(Boolean),
  );

  const toCreate = phoneRows.filter((p) => !linkedSet.has(p.id));
  if (!toCreate.length) return 0;

  const rows = toCreate.map((p) => ({
    family_id: familyId,
    role: "caregiver" as const,
    display_name: p.display_name?.trim() || p.phone_e164,
    linked_phone_id: p.id,
    preferred_channel: "sms",
    preferred_language: "de",
    escalation_priority: 200,
    metadata: { stub: true, created_via: "phone_link_autostub" },
  }));
  const { error } = await client.from("caregiver_profiles").insert(rows);
  if (error) {
    console.error("[identity] stub insert failed", error);
    return 0;
  }
  return rows.length;
}
