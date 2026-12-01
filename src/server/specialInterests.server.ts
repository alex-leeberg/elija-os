/**
 * specialInterests.server — "Themen des Kindes" the parents can actually edit.
 *
 * The topic tiles of the talker are fed by `special_interests`. Until now only
 * the background infusion wrote there, so a family could see a topic it could
 * neither rename nor remove. This module is the missing hand: create, rename,
 * set strength, fade (hide) and soft-delete — nothing is ever hard-deleted, so
 * a place can never vanish under the child's finger mid-tap.
 *
 * Scope: interests are per family (the table has no global row), so the founder
 * curates the Demo Master's list, which the public demo mirrors on reset.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { talkSlugify } from "@elija-os/core/talk/talkDynamic";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { assertSandboxAllowed } from "./demoSandbox.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const db = () => supabaseAdmin as any;

export type SpecialInterest = {
  id: string;
  tag: string;
  /** Stable place key of this theme on the talker; survives a rename. */
  slug: string;
  /** 1–5: how strongly this topic carries the child right now. */
  intensity: number;
  /** Set = faded out; the tile is gone from the board, the history stays. */
  fadedAt: string | null;
  source: string;
};

function normalizeTag(raw: string): string {
  const text = raw.replace(/\s+/g, " ").trim();
  if (text.length < 2 || text.length > 60) throw new Error("interest-tag-invalid");
  return text;
}

function normalizeIntensity(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 3;
  return Math.min(5, Math.max(1, Math.round(value)));
}

export async function listSpecialInterests(accessToken: string): Promise<{
  interests: SpecialInterest[];
}> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data, error } = await db()
    .from("special_interests")
    .select("id, tag, slug, intensity, faded_at, source")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("faded_at", { ascending: true, nullsFirst: true })
    .order("intensity", { ascending: false })
    .limit(200);
  if (error) throw new Error("interests-read-failed");
  return {
    interests: ((data ?? []) as any[]).map((row) => ({
      id: row.id as string,
      tag: (row.tag as string) ?? "",
      slug: (row.slug as string | null) ?? talkSlugify((row.tag as string) ?? ""),
      intensity: normalizeIntensity(row.intensity as number),
      fadedAt: (row.faded_at as string | null) ?? null,
      source: (row.source as string) ?? "manual",
    })),
  };
}

export async function createSpecialInterest(
  accessToken: string,
  input: { tag: string; intensity?: number },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSandboxAllowed(admin.familyId, "talker-curation");
  const tag = normalizeTag(input.tag);
  const { error } = await db().from("special_interests").insert({
    family_id: admin.familyId,
    tag,
    // The place key is fixed at birth, so a later rename never moves the tile.
    slug: talkSlugify(tag) || null,
    intensity: normalizeIntensity(input.intensity),
    source: "manual",
  });
  // A repeat of the same topic is not a failure — the unique index already
  // guarantees one row per family and tag.
  if (error && !String(error.message ?? "").includes("uniq_special_interest_family_tag")) {
    throw new Error("interest-create-failed");
  }
  return listSpecialInterests(accessToken);
}

/**
 * PATCH semantics: an absent field keeps the stored value. Never write a whole
 * row from a partial payload.
 */
export async function updateSpecialInterest(
  accessToken: string,
  input: { id?: string; slug?: string; tag?: string; intensity?: number; faded?: boolean },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSandboxAllowed(admin.familyId, "talker-curation");
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof input.tag === "string") patch['tag'] = normalizeTag(input.tag);
  if (typeof input.intensity === "number") patch['intensity'] = normalizeIntensity(input.intensity);
  if (typeof input.faded === "boolean") {
    patch['faded_at'] = input.faded ? new Date().toISOString() : null;
  }
  let query = db()
    .from("special_interests")
    .update(patch)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  if (input.id) query = query.eq("id", input.id);
  else if (input.slug) query = query.eq("slug", input.slug);
  else throw new Error("interest-update-failed");
  const { error } = await query;
  if (error) throw new Error("interest-update-failed");
  return listSpecialInterests(accessToken);
}

/** Soft delete: the row stays for history, the tile disappears. */
export async function deleteSpecialInterest(
  accessToken: string,
  input: { id?: string; slug?: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSandboxAllowed(admin.familyId, "talker-curation");
  const now = new Date().toISOString();
  let query = db()
    .from("special_interests")
    .update({ is_deleted: true, deleted_at: now, updated_at: now })
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  // The workbench knows a tile by its place key, the list by its row id.
  if (input.id) query = query.eq("id", input.id);
  else if (input.slug) query = query.eq("slug", input.slug);
  else throw new Error("interest-delete-failed");
  const { error } = await query;
  if (error) throw new Error("interest-delete-failed");
  return listSpecialInterests(accessToken);
}
