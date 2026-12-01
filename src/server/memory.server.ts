/**
 * Phase 8.3 — Long-term memory (RAG) helpers.
 * All writes happen via the service-role client (bypasses RLS).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { aiGatewayFetch, AI_EMBED_URL } from "@/server/aiGateway.server";
import { createHash } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

const AI_GATEWAY_EMBED_URL = AI_EMBED_URL;
export const EMBEDDING_MODEL = "google/text-embedding-004";
export const EMBEDDING_DIMS = 768;

export type SourceType = "day_index" | "document" | "logbook" | "family_event" | "health_observation";

export type MemoryChunkInput = {
  familyId: string;
  sourceType: SourceType;
  sourceId: string | null;
  sourceDate: string | null; // YYYY-MM-DD
  content: string;
  metadata?: Record<string, unknown>;
};

export type MemoryRecallHit = {
  id: string;
  sourceType: SourceType;
  sourceId: string | null;
  sourceDate: string | null;
  content: string;
  metadata: { [key: string]: JsonValue };
  similarity: number;
};

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

/** Single embedding via Lovable AI Gateway (OpenAI-compatible /v1/embeddings). */
export async function embedText(text: string, familyId?: string | null): Promise<number[] | null> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) {
    console.error("[memory] LOVABLE_API_KEY missing");
    return null;
  }
  const trimmed = text.trim().slice(0, 8000);
  if (!trimmed) return null;
  const res = await aiGatewayFetch(AI_GATEWAY_EMBED_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: trimmed }),
  }, { familyId: familyId ?? null, purpose: familyId ? undefined : "system", trigger: "cron" });
  if (!res.ok) {
    let body = "";
    try { body = await res.text(); } catch { /* ignore */ }
    console.error("[memory] embed failed", res.status, body.slice(0, 400));
    return null;
  }
  const data = (await res.json()) as {
    data?: Array<{ embedding?: number[] }>;
  };
  const vec = data.data?.[0]?.embedding;
  if (!Array.isArray(vec) || vec.length !== EMBEDDING_DIMS) {
    console.error("[memory] unexpected embedding shape", vec?.length);
    return null;
  }
  return vec;
}

/** Upsert one memory chunk (skips if same family+source+content_hash already exists). */
export async function upsertMemoryChunk(input: MemoryChunkInput): Promise<{
  ok: boolean;
  inserted: boolean;
  reason?: string;
}> {
  const client = supabaseAdmin as any;
  const content = input.content.trim();
  if (!content) return { ok: false, inserted: false, reason: "empty" };

  const contentHash = sha256(content);

  // Skip if identical chunk already embedded
  const { data: existing } = await client
    .from("memory_chunks")
    .select("id")
    .eq("family_id", input.familyId)
    .eq("source_type", input.sourceType)
    .eq("content_hash", contentHash)
    .eq("is_deleted", false)
    .maybeSingle();
  if (existing?.id) return { ok: true, inserted: false, reason: "duplicate" };

  const embedding = await embedText(content, input.familyId);
  if (!embedding) return { ok: false, inserted: false, reason: "embed-failed" };

  const { error } = await client.from("memory_chunks").insert({
    family_id: input.familyId,
    source_type: input.sourceType,
    source_id: input.sourceId,
    source_date: input.sourceDate,
    content,
    embedding: embedding as unknown as string, // pgvector accepts JS array
    metadata: input.metadata ?? {},
    embedding_model: EMBEDDING_MODEL,
    content_hash: contentHash,
  });
  if (error) {
    console.error("[memory] insert failed", error.message);
    return { ok: false, inserted: false, reason: error.message };
  }
  return { ok: true, inserted: true };
}

// =============================================================================
// Delta-Sync — incremental embedding (Phase 9: Agentic Heart Overhaul)
// =============================================================================

import {
  decideEmbedAction,
  pickNextBatch,
  type DeltaCursor,
  type DeltaRow,
} from "@/lib/memory/deltaCursor";

const DELTA_PER_RUN_CAP = 100;

/**
 * Estimated cost in cents per embedded chunk. Used for budget accounting.
 * google/text-embedding-004 is ~$0.00013 per 1k tokens; our chunks average
 * <200 tokens → ~0.0013 ¢ per chunk → we charge a flat 1¢ per 100 embeddings
 * (rounded up). Conservative.
 */
export function estimateEmbeddingCents(rowsEmbedded: number): number {
  return Math.ceil(rowsEmbedded / 100);
}

type DeltaSourceConfig = {
  sourceType: SourceType;
  table: string;
  cursorColumn: string;
  selectColumns: string;
  pickDate: (row: any) => string | null;
  build: (row: any) => string;
  pickMeta: (row: any) => Record<string, unknown>;
  /** Some tables have no `is_deleted` column. */
  filterDeleted: boolean;
};

const DELTA_SOURCES: DeltaSourceConfig[] = [
  {
    sourceType: "day_index",
    table: "day_index",
    cursorColumn: "updated_at",
    selectColumns:
      "id, family_id, day_date, updated_at, mood_avg, sleep_avg, event_count, document_count, logbook_count, nutrition_count, planner_count, health_count, has_clinic, has_meltdown, has_holiday, dominant_tags, summary",
    pickDate: (r) => r.day_date ?? null,
    build: buildDayIndexText,
    pickMeta: (r) => ({ mood_avg: r.mood_avg, sleep_avg: r.sleep_avg, has_clinic: r.has_clinic }),
    filterDeleted: false,
  },
  {
    sourceType: "logbook",
    table: "daily_logbook_entries",
    cursorColumn: "updated_at",
    selectColumns: "id, family_id, entry_date, updated_at, sleep_rating, mood_rating, notes",
    pickDate: (r) => r.entry_date ?? null,
    build: buildLogbookText,
    pickMeta: (r) => ({ sleep_rating: r.sleep_rating, mood_rating: r.mood_rating }),
    filterDeleted: true,
  },
  {
    sourceType: "document",
    table: "documents_registry",
    cursorColumn: "updated_at",
    selectColumns: "id, family_id, document_date, created_at, updated_at, title, document_type, metadata",
    pickDate: (r) => r.document_date ?? (r.created_at ? String(r.created_at).slice(0, 10) : null),
    build: buildDocumentText,
    pickMeta: (r) => ({ title: r.title, document_type: r.document_type }),
    filterDeleted: true,
  },
  {
    sourceType: "family_event",
    table: "family_events",
    cursorColumn: "occurred_at",
    selectColumns: "id, family_id, occurred_at, event_type, severity, payload",
    pickDate: (r) => (r.occurred_at ? String(r.occurred_at).slice(0, 10) : null),
    build: buildFamilyEventText,
    pickMeta: (r) => ({ event_type: r.event_type, severity: r.severity }),
    filterDeleted: false,
  },
  {
    sourceType: "health_observation",
    table: "health_observations",
    cursorColumn: "updated_at",
    selectColumns:
      "id, family_id, observed_at, updated_at, value_numeric, value_text, unit, metric_type_id, health_metric_types(key)",
    pickDate: (r) => (r.observed_at ? String(r.observed_at).slice(0, 10) : null),
    build: buildHealthObservationText,
    pickMeta: (r) => ({
      metric_key: r.health_metric_types?.key ?? null,
      value_numeric: r.value_numeric,
      value_text: r.value_text,
      unit: r.unit,
    }),
    filterDeleted: true,
  },
];

/**
 * Soft-delete and re-embed: when a source row was edited (new content hash
 * for the same source_id) we mark every prior live chunk for that source_id
 * as deleted, then insert the new chunk. Recall hides is_deleted rows.
 */
async function supersedeChunks(supersedeIds: string[]) {
  if (supersedeIds.length === 0) return;
  const client = supabaseAdmin as any;
  await client
    .from("memory_chunks")
    .update({ is_deleted: true })
    .in("id", supersedeIds);
}

type DeltaSourceResult = {
  source: SourceType;
  scanned: number;
  embedded: number;
  skipped: number;
  superseded: number;
  failed: number;
  cursorAdvancedTo: DeltaCursor | null;
};

export type BuildMemoryDeltaResult = {
  perSource: DeltaSourceResult[];
  totalEmbedded: number;
  totalSkipped: number;
  totalSuperseded: number;
  totalFailed: number;
};

async function readCursor(familyId: string, source: SourceType): Promise<DeltaCursor> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("memory_sync_state")
    .select("last_synced_at, last_synced_id")
    .eq("family_id", familyId)
    .eq("source_type", source)
    .maybeSingle();
  return {
    lastSyncedAt: data?.last_synced_at ?? new Date(0).toISOString(),
    lastSyncedId: data?.last_synced_id ?? null,
  };
}

async function writeCursor(
  familyId: string,
  source: SourceType,
  cursor: DeltaCursor,
  delta: { embedded: number; skipped: number },
) {
  const client = supabaseAdmin as any;
  // Read current totals to add atomically (no SQL helper — best-effort).
  const { data: existing } = await client
    .from("memory_sync_state")
    .select("rows_embedded_total, rows_skipped_total")
    .eq("family_id", familyId)
    .eq("source_type", source)
    .maybeSingle();
  const prevEmbedded = Number(existing?.rows_embedded_total ?? 0);
  const prevSkipped = Number(existing?.rows_skipped_total ?? 0);
  await client.from("memory_sync_state").upsert(
    {
      family_id: familyId,
      source_type: source,
      last_synced_at: cursor.lastSyncedAt,
      last_synced_id: cursor.lastSyncedId,
      rows_embedded_total: prevEmbedded + delta.embedded,
      rows_skipped_total: prevSkipped + delta.skipped,
      last_run_at: new Date().toISOString(),
    },
    { onConflict: "family_id,source_type" },
  );
}

async function fetchCandidates(
  cfg: DeltaSourceConfig,
  familyId: string,
  cursor: DeltaCursor,
): Promise<DeltaRow<any>[]> {
  const client = supabaseAdmin as any;
  let q = client
    .from(cfg.table)
    .select(cfg.selectColumns)
    .eq("family_id", familyId)
    .gte(cfg.cursorColumn, cursor.lastSyncedAt)
    .order(cfg.cursorColumn, { ascending: true })
    .order("id", { ascending: true })
    .limit(DELTA_PER_RUN_CAP * 2); // over-fetch a bit then narrow with filterAfterCursor
  if (cfg.filterDeleted) q = q.eq("is_deleted", false);
  const { data } = await q;
  return ((data ?? []) as any[]).map((row) => ({
    id: String(row.id),
    updatedAt: String(row[cfg.cursorColumn] ?? new Date(0).toISOString()),
    payload: row,
  }));
}

/**
 * Process one (family, source) pair: pick up to DELTA_PER_RUN_CAP new/edited
 * rows since the last cursor, hash-check each, embed only the ones whose
 * content actually changed, soft-delete supersed chunks, then advance the
 * cursor. Idempotent and crash-safe — a failed embed leaves the cursor where
 * it was so the run resumes next time.
 */
async function processSourceForFamily(
  cfg: DeltaSourceConfig,
  familyId: string,
): Promise<DeltaSourceResult> {
  const cursor = await readCursor(familyId, cfg.sourceType);
  const candidates = await fetchCandidates(cfg, familyId, cursor);
  const { batch, nextCursor } = pickNextBatch(candidates, cursor, DELTA_PER_RUN_CAP);
  const result: DeltaSourceResult = {
    source: cfg.sourceType,
    scanned: batch.length,
    embedded: 0,
    skipped: 0,
    superseded: 0,
    failed: 0,
    cursorAdvancedTo: null,
  };
  if (batch.length === 0) return result;

  const client = supabaseAdmin as any;
  // Walk the batch in order so a failure leaves a tight resumable cursor.
  let processedUpTo: DeltaCursor | null = null;
  for (const row of batch) {
    const content = cfg.build(row.payload).trim();
    if (!content) {
      result.skipped++;
      processedUpTo = { lastSyncedAt: row.updatedAt, lastSyncedId: row.id };
      continue;
    }
    const contentHash = sha256(content);

    const { data: priorChunks } = await client
      .from("memory_chunks")
      .select("id, content_hash, is_deleted")
      .eq("family_id", familyId)
      .eq("source_type", cfg.sourceType)
      .eq("source_id", row.id);
    const decision = decideEmbedAction(
      ((priorChunks ?? []) as any[]).map((c) => ({
        id: c.id,
        contentHash: c.content_hash,
        isDeleted: Boolean(c.is_deleted),
      })),
      contentHash,
    );

    if (decision.kind === "skip") {
      result.skipped++;
      processedUpTo = { lastSyncedAt: row.updatedAt, lastSyncedId: row.id };
      continue;
    }

    const embedding = await embedText(content, familyId);
    if (!embedding) {
      result.failed++;
      break; // do not advance the cursor past a failed row
    }

    if (decision.kind === "supersede") {
      await supersedeChunks(decision.supersedeIds);
      result.superseded++;
    }

    const { error } = await client.from("memory_chunks").insert({
      family_id: familyId,
      source_type: cfg.sourceType,
      source_id: row.id,
      source_date: cfg.pickDate(row.payload),
      content,
      embedding: embedding as unknown as string,
      metadata: cfg.pickMeta(row.payload),
      embedding_model: EMBEDDING_MODEL,
      content_hash: contentHash,
    });
    if (error) {
      result.failed++;
      break;
    }
    result.embedded++;
    processedUpTo = { lastSyncedAt: row.updatedAt, lastSyncedId: row.id };
  }

  if (processedUpTo) {
    await writeCursor(familyId, cfg.sourceType, processedUpTo, {
      embedded: result.embedded,
      skipped: result.skipped,
    });
    result.cursorAdvancedTo = processedUpTo;
  } else if (result.failed === 0) {
    // Empty batch with no failures — touch last_run_at via writeCursor.
    await writeCursor(familyId, cfg.sourceType, nextCursor, {
      embedded: 0,
      skipped: 0,
    });
  }

  return result;
}

/**
 * Public entry — process every (family, source) pair once. Designed for the
 * nightly `memory_consolidation` cron. Honors module-level enable/budget
 * gating: families with the module disabled, the AI master-paused, or the
 * budget exhausted are skipped. Returns aggregate counts.
 */
export async function buildMemoryDelta(): Promise<BuildMemoryDeltaResult> {
  const { isAiPaused, isModuleEnabled, withAiBudget } = await import("./aiBudget.server");
  const client = supabaseAdmin as any;
  const { data: families } = await client
    .from("families")
    .select("id")
    .eq("is_deleted", false);

  const perSource: DeltaSourceResult[] = [];

  for (const fam of ((families ?? []) as Array<{ id: string }>)) {
    if (await isAiPaused(fam.id)) continue;
    if (!(await isModuleEnabled(fam.id, "memory_consolidation"))) continue;

    for (const cfg of DELTA_SOURCES) {
      const budgeted = await withAiBudget(
        fam.id,
        "memory_consolidation",
        /* estimatedCents */ 1, // worst-case 1¢/run/source; corrected to real spend below
        () => processSourceForFamily(cfg, fam.id),
        (out) => estimateEmbeddingCents(out.embedded + out.superseded),
      );
      if (budgeted.ok) {
        perSource.push(budgeted.result);
      } else {
        // Budget/disabled — mark this source as a noop so the dashboard reflects it.
        perSource.push({
          source: cfg.sourceType,
          scanned: 0,
          embedded: 0,
          skipped: 0,
          superseded: 0,
          failed: 0,
          cursorAdvancedTo: null,
        });
      }
    }
  }

  return {
    perSource,
    totalEmbedded: perSource.reduce((a, r) => a + r.embedded, 0),
    totalSkipped: perSource.reduce((a, r) => a + r.skipped, 0),
    totalSuperseded: perSource.reduce((a, r) => a + r.superseded, 0),
    totalFailed: perSource.reduce((a, r) => a + r.failed, 0),
  };
}


/** Cosine similarity recall via the SECURITY DEFINER RPC. */
export async function recallMemory(params: {
  familyId: string;
  query: string;
  limit?: number;
  fromDate?: string | null;
  toDate?: string | null;
}): Promise<MemoryRecallHit[]> {
  const embedding = await embedText(params.query, params.familyId);
  if (!embedding) return [];
  const client = supabaseAdmin as any;
  const { data, error } = await client.rpc("match_memory_chunks", {
    _family_id: params.familyId,
    _query_embedding: embedding as unknown as string,
    _match_count: Math.max(1, Math.min(20, params.limit ?? 8)),
    _from_date: params.fromDate ?? null,
    _to_date: params.toDate ?? null,
  });
  if (error) {
    console.error("[memory] recall rpc failed", error.message);
    return [];
  }
  return ((data ?? []) as any[]).map((row) => ({
    id: row.id,
    sourceType: row.source_type,
    sourceId: row.source_id,
    sourceDate: row.source_date,
    content: row.content,
    metadata: row.metadata ?? {},
    similarity: typeof row.similarity === "number" ? row.similarity : Number(row.similarity ?? 0),
  }));
}

/**
 * Phase 5 — instrumented context-aware memory retrieval.
 *
 * Thin wrapper around `recallMemory` that records latency and result counts
 * against the `memory_fetching` agent goal so the watchdog/dashboard can
 * report a heartbeat per AI turn. Failures are swallowed to a `[]` so the
 * caller (Bear / Brain) never crashes if memory is momentarily unavailable.
 */
export async function fetchRelevantMemoryFor(
  familyId: string,
  prompt: string,
  opts: { limit?: number; fromDate?: string | null; toDate?: string | null } = {},
): Promise<MemoryRecallHit[]> {
  // Lazy require to avoid pulling agentWatchdog into modules that don't need it.
  const { withGoalRun } = await import("./agentWatchdog.server");
  const t0 = Date.now();
  const wrapped = await withGoalRun("memory_fetching", async () => {
    const hits = await recallMemory({
      familyId,
      query: prompt,
      limit: opts.limit ?? 6,
      fromDate: opts.fromDate ?? null,
      toDate: opts.toDate ?? null,
    });
    return { hits, latency_ms: Date.now() - t0, count: hits.length };
  });
  const baseHits = wrapped.ok ? wrapped.result?.hits ?? [] : [];

  // Phase 7.2 — append recent social-graph context so the bear knows
  // who the child saw recently and how it went.
  const social = await fetchRecentSocialHits(familyId, 5);
  return [...baseHits, ...social];
}

/**
 * Phase 7.2 — Surfaces the last ~14 days of social_interactions as
 * MemoryRecallHit-shaped rows. Always fresh (not embedding-based) so the bear
 * sees today's people even before the nightly memory consolidation runs.
 */
async function fetchRecentSocialHits(familyId: string, limit: number): Promise<MemoryRecallHit[]> {
  try {
    const client = supabaseAdmin as any;
    const since = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
    const { data } = await client
      .from("social_interactions")
      .select("id, occurred_on, outcome, evidence, contact_id, social_contacts(display_name, relationship)")
      .eq("family_id", familyId)
      .eq("is_deleted", false)
      .gte("occurred_on", since)
      .order("occurred_on", { ascending: false })
      .limit(limit);
    return ((data ?? []) as any[]).map((r) => {
      const name = r.social_contacts?.display_name ?? "Someone";
      const rel = r.social_contacts?.relationship ? ` (${r.social_contacts.relationship})` : "";
      return {
        id: r.id as string,
        sourceType: "family_event" as SourceType,
        sourceId: r.contact_id as string,
        sourceDate: r.occurred_on as string,
        content: `${r.occurred_on} — ${name}${rel}: ${r.outcome}. ${r.evidence ?? ""}`.trim(),
        metadata: { kind: "social_interaction", outcome: r.outcome, contact: name },
        similarity: 1,
      } satisfies MemoryRecallHit;
    });
  } catch {
    return [];
  }
}

// =============================================================================
// Builders — turn raw rows into compact, embeddable text
// =============================================================================

function fmt(n: unknown): string {
  if (n === null || n === undefined) return "—";
  if (typeof n === "number") return Number.isFinite(n) ? n.toFixed(1).replace(/\.0$/, "") : "—";
  return String(n);
}

export function buildDayIndexText(row: any): string {
  const parts: string[] = [];
  parts.push(`Day ${row.day_date}`);
  if (row.mood_avg !== null && row.mood_avg !== undefined) parts.push(`mood ${fmt(row.mood_avg)}/5`);
  if (row.sleep_avg !== null && row.sleep_avg !== undefined) parts.push(`sleep ${fmt(row.sleep_avg)}/5`);
  const counts: string[] = [];
  if (row.logbook_count) counts.push(`${row.logbook_count} logbook`);
  if (row.nutrition_count) counts.push(`${row.nutrition_count} nutrition`);
  if (row.planner_count) counts.push(`${row.planner_count} planner`);
  if (row.health_count) counts.push(`${row.health_count} health`);
  if (row.document_count) counts.push(`${row.document_count} document`);
  if (counts.length) parts.push(counts.join(", "));
  if (Array.isArray(row.dominant_tags) && row.dominant_tags.length)
    parts.push(`tags: ${row.dominant_tags.join(", ")}`);
  if (row.has_clinic) parts.push("clinic visit");
  if (row.has_meltdown) parts.push("meltdown");
  if (row.has_holiday) parts.push("holiday");
  if (row.summary) parts.push(`— ${row.summary}`);
  return parts.join(" · ");
}

export function buildLogbookText(row: any): string {
  const parts = [`Logbook ${row.entry_date}`];
  if (row.sleep_rating) parts.push(`sleep ${row.sleep_rating}/5`);
  if (row.mood_rating) parts.push(`mood ${row.mood_rating}/5`);
  if (row.notes) parts.push(`notes: ${String(row.notes).slice(0, 600)}`);
  return parts.join(" · ");
}

export function buildDocumentText(row: any): string {
  const date = row.document_date ?? (row.created_at ? String(row.created_at).slice(0, 10) : "");
  const parts = [`Document ${date}`, row.title ?? "(untitled)"];
  if (row.document_type) parts.push(`type: ${row.document_type}`);
  if (row.metadata?.summary) parts.push(`summary: ${String(row.metadata.summary).slice(0, 600)}`);
  return parts.join(" · ");
}

export function buildFamilyEventText(row: any): string {
  const date = row.occurred_at ? String(row.occurred_at).slice(0, 10) : "";
  const summary = (row.payload?.summary as string | undefined) ?? row.event_type;
  return `Event ${date} · ${row.event_type} · ${summary ?? ""}`.trim();
}

// =============================================================================
// Nightly batch builder
// =============================================================================

// NOTE: The legacy `buildMemoryBatch()` (30-day re-embed of everything) was
// removed in the Zero-LLM / Vector Delta-Sync overhaul. All nightly memory
// consolidation now flows through `buildMemoryDelta()` above, which uses the
// `memory_sync_state` cursor + content hashing to skip unchanged rows.

export function buildHealthObservationText(row: any): string {
  const date = row.observed_at ? String(row.observed_at).slice(0, 10) : "—";
  const key = row.health_metric_types?.key ?? row.metric_key ?? "metric";
  const valStr =
    row.value_numeric !== null && row.value_numeric !== undefined
      ? `${row.value_numeric}${row.unit ? ` ${row.unit}` : ""}`
      : (row.value_text ?? "—");
  return `Health ${date} · ${key} ${valStr}`;
}


// =============================================================================
// Predictive analytics (Phase 8.3 prep — server primitive only)
// =============================================================================

export type MeltdownRiskSignal = {
  familyId: string;
  asOf: string;
  riskScore: number; // 0..1
  band: "low" | "moderate" | "elevated" | "high";
  drivers: string[];
  sampleSize: number;
};

/**
 * Lightweight heuristic over the last 7 days of day_index + recent meltdown events.
 * Returns a 0..1 risk score the UI can later visualize. Pure read; no writes.
 */
export async function computeMeltdownRisk(familyId: string): Promise<MeltdownRiskSignal> {
  const client = supabaseAdmin as any;
  const since = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
  const sinceTs = new Date(Date.now() - 7 * 86400_000).toISOString();

  const [{ data: days }, { data: meltdowns }] = await Promise.all([
    client
      .from("day_index")
      .select("day_date, mood_avg, sleep_avg, has_meltdown, has_clinic")
      .eq("family_id", familyId)
      .gte("day_date", since),
    client
      .from("family_events")
      .select("occurred_at")
      .eq("family_id", familyId)
      .eq("event_type", "meltdown")
      .gte("occurred_at", sinceTs),
  ]);

  const dayRows = (days ?? []) as any[];
  const meltdownCount = (meltdowns ?? []).length;
  const moodVals = dayRows.map((d) => Number(d.mood_avg)).filter((n) => Number.isFinite(n));
  const sleepVals = dayRows.map((d) => Number(d.sleep_avg)).filter((n) => Number.isFinite(n));
  const moodAvg = moodVals.length ? moodVals.reduce((a, b) => a + b, 0) / moodVals.length : null;
  const sleepAvg = sleepVals.length ? sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length : null;
  const clinicDays = dayRows.filter((d) => d.has_clinic).length;

  // Heuristic: low mood/sleep + recent meltdowns + clinic stress raises risk.
  let score = 0;
  const drivers: string[] = [];
  if (moodAvg !== null && moodAvg < 3) {
    score += (3 - moodAvg) * 0.18;
    drivers.push(`Low mood avg (${moodAvg.toFixed(1)}/5)`);
  }
  if (sleepAvg !== null && sleepAvg < 3) {
    score += (3 - sleepAvg) * 0.18;
    drivers.push(`Low sleep avg (${sleepAvg.toFixed(1)}/5)`);
  }
  if (meltdownCount > 0) {
    score += Math.min(0.4, meltdownCount * 0.15);
    drivers.push(`${meltdownCount} meltdown event(s) in last 7d`);
  }
  if (clinicDays > 0) {
    score += Math.min(0.15, clinicDays * 0.08);
    drivers.push(`${clinicDays} clinic day(s)`);
  }

  const riskScore = Math.max(0, Math.min(1, score));
  const band: MeltdownRiskSignal["band"] =
    riskScore >= 0.7 ? "high" : riskScore >= 0.45 ? "elevated" : riskScore >= 0.2 ? "moderate" : "low";

  return {
    familyId,
    asOf: new Date().toISOString(),
    riskScore: Number(riskScore.toFixed(3)),
    band,
    drivers,
    sampleSize: dayRows.length,
  };
}
