/**
 * Phase 9.5 — Child profile (server-only).
 *
 * The Bear-Brother's "ground truth" about Elija. Single active row per family.
 * Injected verbatim into composeSystemPrompt as the <CHILD_PROFILE> block.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

export type BiologicalSex = "male" | "female";

export type ChildProfile = {
  id: string;
  familyId: string;
  displayName: string;
  pronouns: string | null;
  biologicalSex: BiologicalSex | null;
  dateOfBirth: string | null;
  diagnosis: string | null;
  sensoryProfile: string | null;
  communicationStyle: string | null;
  interests: string | null;
  triggers: string | null;
  calmingStrategies: string | null;
  rulesOfEngagement: string | null;
  freeformNotes: string | null;
  updatedAt: string;
};

const COLUMNS =
  "id, family_id, display_name, pronouns, biological_sex, date_of_birth, diagnosis, sensory_profile, " +
  "communication_style, interests, triggers, calming_strategies, rules_of_engagement, " +
  "freeform_notes, updated_at";

function rowToProfile(row: any): ChildProfile {
  return {
    id: row.id,
    familyId: row.family_id,
    displayName: row.display_name ?? "Elija",
    pronouns: row.pronouns ?? null,
    biologicalSex: (row.biological_sex === "male" || row.biological_sex === "female")
      ? row.biological_sex
      : null,
    dateOfBirth: row.date_of_birth ?? null,
    diagnosis: row.diagnosis ?? null,
    sensoryProfile: row.sensory_profile ?? null,
    communicationStyle: row.communication_style ?? null,
    interests: row.interests ?? null,
    triggers: row.triggers ?? null,
    calmingStrategies: row.calming_strategies ?? null,
    rulesOfEngagement: row.rules_of_engagement ?? null,
    freeformNotes: row.freeform_notes ?? null,
    updatedAt: row.updated_at,
  };
}

export async function getActiveChildProfile(familyId: string): Promise<ChildProfile | null> {
  const { data } = await (supabaseAdmin as any)
    .from("child_profiles")
    .select(COLUMNS)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? rowToProfile(data) : null;
}

export type ChildProfileUpsert = {
  displayName?: string;
  pronouns?: string | null;
  biologicalSex?: BiologicalSex | null;
  dateOfBirth?: string | null;
  diagnosis?: string | null;
  sensoryProfile?: string | null;
  communicationStyle?: string | null;
  interests?: string | null;
  triggers?: string | null;
  calmingStrategies?: string | null;
  rulesOfEngagement?: string | null;
  freeformNotes?: string | null;
};

export async function upsertChildProfile(
  accessToken: string,
  input: ChildProfileUpsert,
): Promise<ChildProfile> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const existing = await getActiveChildProfile(admin.familyId);
  const normalizedSex: BiologicalSex | null =
    input.biologicalSex === "male" || input.biologicalSex === "female"
      ? input.biologicalSex
      : null;
  const payload = {
    family_id: admin.familyId,
    display_name: input.displayName?.trim() || existing?.displayName || "Elija",
    pronouns: input.pronouns?.toString().trim() || null,
    biological_sex: normalizedSex,
    date_of_birth: input.dateOfBirth || null,
    diagnosis: input.diagnosis?.toString().trim() || null,
    sensory_profile: input.sensoryProfile?.toString().trim() || null,
    communication_style: input.communicationStyle?.toString().trim() || null,
    interests: input.interests?.toString().trim() || null,
    triggers: input.triggers?.toString().trim() || null,
    calming_strategies: input.calmingStrategies?.toString().trim() || null,
    rules_of_engagement: input.rulesOfEngagement?.toString().trim() || null,
    freeform_notes: input.freeformNotes?.toString().trim() || null,
    is_active: true,
    is_deleted: false,
    updated_by: admin.userId,
  };

  if (existing) {
    const { error } = await client
      .from("child_profiles")
      .update(payload)
      .eq("id", existing.id)
      .eq("family_id", admin.familyId);
    if (error) throw new Error("child-profile-update-failed");
  } else {
    const { error } = await client
      .from("child_profiles")
      .insert({ ...payload, created_by: admin.userId });
    if (error) throw new Error("child-profile-insert-failed");
  }

  const refreshed = await getActiveChildProfile(admin.familyId);
  if (!refreshed) throw new Error("child-profile-load-failed");
  return refreshed;
}

/** Build the <CHILD_PROFILE> block for system-prompt injection. */
export function buildChildProfileBlock(profile: ChildProfile | null): string {
  if (!profile) return "";
  const lines: string[] = ["<CHILD_PROFILE>"];
  lines.push(`Name: ${profile.displayName}${profile.pronouns ? ` (${profile.pronouns})` : ""}`);
  if (profile.dateOfBirth) lines.push(`Date of birth: ${profile.dateOfBirth}`);
  if (profile.diagnosis) lines.push(`Diagnosis: ${profile.diagnosis}`);
  if (profile.sensoryProfile) lines.push(`Sensory profile: ${profile.sensoryProfile}`);
  if (profile.communicationStyle)
    lines.push(`Communication style: ${profile.communicationStyle}`);
  if (profile.interests) lines.push(`Interests / strengths: ${profile.interests}`);
  if (profile.triggers) lines.push(`Triggers to avoid: ${profile.triggers}`);
  if (profile.calmingStrategies)
    lines.push(`Calming strategies that work: ${profile.calmingStrategies}`);
  if (profile.rulesOfEngagement)
    lines.push(`Rules of engagement: ${profile.rulesOfEngagement}`);
  if (profile.freeformNotes) lines.push(`Notes: ${profile.freeformNotes}`);
  lines.push("</CHILD_PROFILE>");
  return lines.join("\n") + "\n";
}
