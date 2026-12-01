/**
 * aiPrompts.server — the Glass Box.
 *
 * Every instruction text the research pipeline sends is addressed by a
 * `PromptKey` and resolved here: the active row in `ai_prompt_versions` wins,
 * the shipped constant is the fallback. Saving a new body always writes a new
 * version and activates it, so nothing is ever overwritten in place and the
 * founder can walk back to any earlier wording.
 *
 * Founder-only: reads and writes go through `requireFounder`, and the table has
 * no anon/authenticated policy at all.
 */

import {
  CURATION_GUARDRAILS,
  DECISION_CONTRACT,
} from "@elija-os/core/science/curationKernel";
import { CLAIM_SUBJECT } from "@elija-os/core/science/curationSubjects/claimSubject";
import { LINK_SUBJECT } from "@elija-os/core/science/curationSubjects/linkSubject";
import { TERM_SUBJECT } from "@elija-os/core/science/curationSubjects/termSubject";
import {
  PROMPT_KEYS,
  isPromptLocked,
  type PromptKey,
} from "@elija-os/core/science/promptKeys";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEFAULT_CONSOLIDATE_PROMPT, DEFAULT_HARVEST_PROMPT } from "./sciencePrompts.server";

/** Shipped bodies — the floor under every resolution. */
export const DEFAULT_PROMPTS: Record<PromptKey, string> = {
  "mining.harvest": DEFAULT_HARVEST_PROMPT,
  "mining.consolidate": DEFAULT_CONSOLIDATE_PROMPT,
  "curation.guardrails": CURATION_GUARDRAILS,
  "curation.claim": CLAIM_SUBJECT.instructions,
  "curation.term_link": LINK_SUBJECT.instructions,
  "curation.term": TERM_SUBJECT.instructions,
  "curation.contract": DECISION_CONTRACT,
};

export type ResolvedPrompt = {
  key: PromptKey;
  body: string;
  /** null when the shipped default is in use (no row yet). */
  version: number | null;
  locked: boolean;
};

export type PromptVersionRow = {
  id: string;
  version: number;
  body: string;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
};

/** Short-lived cache: a mining drain resolves the same key on every window. */
const CACHE_MS = 30_000;
const cache = new Map<PromptKey, { at: number; value: ResolvedPrompt }>();

export function invalidatePromptCache(key?: PromptKey): void {
  if (key) cache.delete(key);
  else cache.clear();
}

/**
 * The body to send right now. Never throws on a database problem: a prompt
 * lookup failure must degrade to the shipped wording, not stall the pipeline.
 */
export async function resolvePrompt(key: PromptKey): Promise<ResolvedPrompt> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  let value: ResolvedPrompt = {
    key,
    body: DEFAULT_PROMPTS[key],
    version: null,
    locked: isPromptLocked(key),
  };
  if (!isPromptLocked(key)) {
    try {
      const { data } = await supabaseAdmin
        .from("ai_prompt_versions")
        .select("version, body")
        .eq("prompt_key", key)
        .eq("is_active", true)
        .maybeSingle();
      if (data?.body) value = { ...value, body: data.body, version: data.version };
    } catch {
      /* fall through to the shipped default */
    }
  }
  cache.set(key, { at: Date.now(), value });
  return value;
}

/**
 * Seed the shipped wording as `version 1` for any editable key that has no row
 * yet. Seeding from the code constant (rather than from a migration literal)
 * makes the baseline byte-identical to what the pipeline would have sent, and
 * it can never drift when a default is reworded in a release. Idempotent, and
 * silent on failure: a seed problem must never block the drawer or the miner.
 */
export async function ensurePromptsSeeded(): Promise<void> {
  try {
    const { data } = await supabaseAdmin.from("ai_prompt_versions").select("prompt_key");
    const present = new Set((data ?? []).map((row: any) => row.prompt_key as string));
    const missing = PROMPT_KEYS.filter((key) => !isPromptLocked(key) && !present.has(key));
    if (missing.length === 0) return;
    await supabaseAdmin.from("ai_prompt_versions").insert(
      missing.map((key) => ({
        prompt_key: key,
        version: 1,
        body: DEFAULT_PROMPTS[key],
        notes: "Ausgelieferte Fassung (Basislinie)",
        is_active: true,
        created_by: null,
      })),
    );
    for (const key of missing) invalidatePromptCache(key);
  } catch {
    /* the shipped default stays in force */
  }
}

/** All keys at once, for the rules drawer overview. */
export async function resolveAllPrompts(): Promise<ResolvedPrompt[]> {
  await ensurePromptsSeeded();
  return Promise.all(PROMPT_KEYS.map((key) => resolvePrompt(key)));
}

export async function listPromptVersions(key: PromptKey): Promise<PromptVersionRow[]> {
  await ensurePromptsSeeded();
  const { data, error } = await supabaseAdmin
    .from("ai_prompt_versions")
    .select("id, version, body, notes, is_active, created_at")
    .eq("prompt_key", key)
    .order("version", { ascending: false })
    .limit(40);
  if (error) throw new Error(error.message);

  return (data ?? []).map((row: any) => ({
    id: row.id,
    version: row.version,
    body: row.body,
    notes: row.notes ?? null,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  }));
}

/**
 * Append a new version and make it active. Deactivating first keeps the partial
 * unique index (one active row per key) satisfied.
 */
export async function savePromptVersion(input: {
  key: PromptKey;
  body: string;
  notes?: string | null;
  createdBy?: string | null;
}): Promise<PromptVersionRow> {
  if (isPromptLocked(input.key)) throw new Error("prompt-locked");
  const body = input.body.trim();
  if (body.length < 40) throw new Error("prompt-too-short");

  const { data: last } = await supabaseAdmin
    .from("ai_prompt_versions")
    .select("version")
    .eq("prompt_key", input.key)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextVersion = (last?.version ?? 0) + 1;

  await supabaseAdmin
    .from("ai_prompt_versions")
    .update({ is_active: false })
    .eq("prompt_key", input.key)
    .eq("is_active", true);

  const { data, error } = await supabaseAdmin
    .from("ai_prompt_versions")
    .insert({
      prompt_key: input.key,
      version: nextVersion,
      body,
      notes: input.notes ?? null,
      is_active: true,
      created_by: input.createdBy ?? null,
    })
    .select("id, version, body, notes, is_active, created_at")
    .single();
  if (error) throw new Error(error.message);

  invalidatePromptCache(input.key);
  return {
    id: data.id,
    version: data.version,
    body: data.body,
    notes: data.notes ?? null,
    isActive: true,
    createdAt: data.created_at,
  };
}

/** Roll back to an earlier version without losing the newer wording. */
export async function activatePromptVersion(key: PromptKey, versionId: string): Promise<void> {
  if (isPromptLocked(key)) throw new Error("prompt-locked");
  await supabaseAdmin
    .from("ai_prompt_versions")
    .update({ is_active: false })
    .eq("prompt_key", key)
    .eq("is_active", true);
  const { error } = await supabaseAdmin
    .from("ai_prompt_versions")
    .update({ is_active: true })
    .eq("id", versionId)
    .eq("prompt_key", key);
  if (error) throw new Error(error.message);
  invalidatePromptCache(key);
}

/** Drop every override for a key: back to the shipped default. */
export async function resetPrompt(key: PromptKey): Promise<void> {
  if (isPromptLocked(key)) throw new Error("prompt-locked");
  await supabaseAdmin
    .from("ai_prompt_versions")
    .update({ is_active: false })
    .eq("prompt_key", key)
    .eq("is_active", true);
  invalidatePromptCache(key);
}

/**
 * The composed rubric one curation queue exports with — resolved server-side so
 * the founder's edited text is exactly what the external model reads.
 */
export async function resolveCurationRubric(
  entity: "claim" | "term_link" | "term",
): Promise<{ rubric: string; guardrails: string; contract: string; version: number | null }> {
  const key: PromptKey =
    entity === "claim"
      ? "curation.claim"
      : entity === "term_link"
        ? "curation.term_link"
        : "curation.term";
  const [rubric, guardrails] = await Promise.all([
    resolvePrompt(key),
    resolvePrompt("curation.guardrails"),
  ]);
  return {
    rubric: rubric.body,
    guardrails: guardrails.body,
    contract: DECISION_CONTRACT,
    version: rubric.version,
  };
}
