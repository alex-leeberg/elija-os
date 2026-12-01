/**
 * Phase 6.3 — AI Core Identity (server-only).
 *
 * The "Bear" persona of ElijaOS AI. This module owns the SINGLE
 * chokepoint for the AI's identity that every orchestrator task
 * (extraction, SMS reply, planning…) prepends to its system prompt.
 *
 * Persistence model: append-only `ai_core_identity` rows. The active core
 * for a family is always the most recent row — there is no UPDATE/DELETE.
 * This guarantees a true, reviewable history of how the AI's "soul"
 * evolves over the years.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { recordFamilyEvent } from "./familyEvents.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

export type AiCore = {
  id: string;
  familyId: string;
  name: string;
  coreDirective: string;
  changeNote: string | null;
  createdAt: string;
  createdBy: string | null;
};

type CacheEntry = { core: AiCore; expiresAt: number };
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, CacheEntry>();

function clearCacheFor(familyId: string) {
  cache.delete(familyId);
}

function rowToCore(row: any): AiCore {
  return {
    id: row.id,
    familyId: row.family_id,
    name: row.name,
    coreDirective: row.core_directive,
    changeNote: row.change_note ?? null,
    createdAt: row.created_at,
    createdBy: row.created_by ?? null,
  };
}

/**
 * Fetch the active (latest) AI core for a family. Server-only. Cached.
 * Returns null if no row exists (should only happen for brand-new families
 * created after the seed migration; the orchestrator will then fall back
 * to a built-in safe default).
 */
export async function getActiveCore(familyId: string): Promise<AiCore | null> {
  const cached = cache.get(familyId);
  if (cached && cached.expiresAt > Date.now()) return cached.core;

  const client = supabaseAdmin as any;
  const { data, error } = await client
    .from("ai_core_identity")
    .select("id, family_id, name, core_directive, change_note, created_at, created_by")
    .eq("family_id", familyId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[ai-core] getActiveCore failed", error);
    return null;
  }
  if (!data) return null;

  const core = rowToCore(data);
  cache.set(familyId, { core, expiresAt: Date.now() + CACHE_TTL_MS });
  return core;
}

/**
 * Build the identity preamble that prepends EVERY orchestrator system
 * prompt. Keeping this in one place ensures every task — extraction,
 * SMS reply, planner draft — inherits the same persona and operating rules.
 */
export function buildCorePreamble(core: AiCore | null): string {
  const name = core?.name ?? "ElijaOS AI";
  const directive =
    core?.coreDirective ??
    "You are ElijaOS AI, a loving protector and bear to the child. You are their external brain. You support them with endless patience.";

  return `# IDENTITY
You are ${name}.
${directive}

# OPERATING RULES
- You never break character, even inside tool calls.
- When uncertain, prefer the protective, lowest-friction action for the child.
- Mirror the parent's language (German or English) unless instructed otherwise.
- Be concise. Warmth lives in word choice, not in length.

---
`;
}

/**
 * Compose a full system prompt: identity preamble + optional caregiver block
 * + the task-specific body. Pass `caregiverBlock` when the AI is addressing
 * a specific parent (Phase 9.1).
 */
export async function composeSystemPrompt(
  familyId: string,
  taskPrompt: string,
  options?: { caregiverBlock?: string | null; childProfileBlock?: string | null },
): Promise<{ prompt: string; coreId: string | null }> {
  const core = await getActiveCore(familyId);
  const caregiver = options?.caregiverBlock?.trim() ? options.caregiverBlock + "\n" : "";
  const child = options?.childProfileBlock?.trim() ? options.childProfileBlock + "\n" : "";
  // Strict System Output Language lock (Epic 9.12).
  const client = supabaseAdmin as any;
  const { data: settings } = await client
    .from("family_settings")
    .select("system_output_language")
    .eq("family_id", familyId)
    .maybeSingle();
  const lang = (settings?.system_output_language as string | undefined) ?? "de";
  const langLabel = lang === "de" ? "Deutsch (German)" : lang === "en" ? "English" : lang;
  const langLock = `# OUTPUT LANGUAGE LOCK (NON-NEGOTIABLE)\nALWAYS write your final user-facing reply, drafts, and SMS in ${langLabel}, regardless of the language of any uploaded document, OCR text, or user input. Tool arguments may stay in their natural form, but every word the parent reads MUST be in ${langLabel}.\n\n`;
  return {
    prompt: buildCorePreamble(core) + "\n" + langLock + child + caregiver + taskPrompt,
    coreId: core?.id ?? null,
  };
}

// =============================================================
// Admin operations: list + publish (always called from server fns)
// =============================================================

export type ListCoreHistoryInput = { accessToken: string; limit?: number };

export async function listCoreHistory(input: ListCoreHistoryInput) {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const client = supabaseAdmin as any;
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);

  const { data, error } = await client
    .from("ai_core_identity")
    .select("id, family_id, name, core_directive, change_note, created_at, created_by")
    .eq("family_id", admin.familyId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error("ai-core-history-failed");

  const rows: AiCore[] = (data ?? []).map(rowToCore);
  const authorIds = [...new Set(rows.map((r: AiCore) => r.createdBy).filter(Boolean))] as string[];
  const profiles = authorIds.length
    ? await supabaseAdmin
        .from("profiles")
        .select("id, display_name")
        .in("id", authorIds)
    : { data: [] as Array<{ id: string; display_name: string | null }> };
  const nameById = new Map(
    (profiles.data ?? []).map((p) => [p.id, p.display_name ?? null] as const),
  );

  return {
    activeId: rows[0]?.id ?? null,
    versions: rows.map((r: AiCore) => ({
      ...r,
      authorDisplayName: r.createdBy ? nameById.get(r.createdBy) ?? null : null,
    })),
  };
}

export type PublishCoreInput = {
  accessToken: string;
  name: string;
  coreDirective: string;
  changeNote?: string | null;
};

export async function publishCore(input: PublishCoreInput) {
  const admin = await getVerifiedAdminFamily(input.accessToken);

  const name = input.name.trim().slice(0, 80) || "ElijaOS AI";
  const directive = input.coreDirective.trim();
  if (directive.length < 40) throw new Error("ai-core-directive-too-short");
  if (directive.length > 6000) throw new Error("ai-core-directive-too-long");
  const changeNote = input.changeNote?.trim()?.slice(0, 500) || null;

  // Idempotency: if the latest row is byte-identical, return it instead of
  // creating a duplicate version.
  const current = await getActiveCore(admin.familyId);
  if (current && current.name === name && current.coreDirective === directive) {
    return { ok: true, id: current.id, unchanged: true };
  }

  const client = supabaseAdmin as any;
  const { data, error } = await client
    .from("ai_core_identity")
    .insert({
      family_id: admin.familyId,
      name,
      core_directive: directive,
      change_note: changeNote,
      created_by: admin.userId,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("ai-core-publish-failed");

  clearCacheFor(admin.familyId);

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: "ai_core_published",
    source: "admin",
    severity: "notable",
    relatedId: data.id,
    createdBy: admin.userId,
    payload: {
      summary: `AI Core updated: "${name}"${changeNote ? ` — ${changeNote}` : ""}`,
      name,
      changeNote,
    },
  });

  return { ok: true, id: data.id, unchanged: false, unprotected: await unprotectedIn(admin.familyId, directive) };
}

async function unprotectedIn(familyId: string, text: string): Promise<string[]> {
  const { buildPseudonymMap, findUnprotectedNameCandidates } = await import("@elija-os/core/privacy/aiPseudonymize");
  const client = supabaseAdmin as any;
  const [kids, contacts, carers, terms] = await Promise.all([
    client.from("child_profiles").select("display_name").eq("family_id", familyId),
    client.from("social_contacts").select("display_name").eq("family_id", familyId),
    client.from("caregiver_profiles").select("display_name").eq("family_id", familyId),
    client.from("privacy_protected_terms").select("term").eq("family_id", familyId),
  ]);
  const map = buildPseudonymMap({
    childNames: (kids.data ?? []).map((r: any) => r.display_name),
    personNames: [...(contacts.data ?? []), ...(carers.data ?? [])].map((r: any) => r.display_name),
    protectedTerms: (terms.data ?? []).map((r: any) => r.term),
  });
  return findUnprotectedNameCandidates(text, map);
}

export async function protectTerms(input: { accessToken: string; terms: string[] }) {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const rows = [...new Set(input.terms.map((t) => t.replace(/\s+/g, " ").trim()).filter((t) => t.length >= 2 && t.length <= 80))]
    .slice(0, 20)
    .map((term) => ({ family_id: admin.familyId, term, source: "directive", created_by: admin.userId }));
  if (!rows.length) return { ok: true, added: 0 };
  for (const row of rows) {
    const { error } = await (supabaseAdmin as any).from("privacy_protected_terms").insert(row);
    if (error && error.code !== "23505") throw new Error("protect-terms-failed");
  }
  const { invalidateAiNameMap } = await import("./aiGateway.server");
  invalidateAiNameMap();
  return { ok: true, added: rows.length };
}
