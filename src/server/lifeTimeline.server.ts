/**
 * Phase 8.1 / 8.2 + Epic 9.13 — Life Timeline server helpers.
 *
 * `listTimelineDays`  — unified macro view (one row = one day, past + future).
 * `getTimelineDay`    — Trello-style daily drawer aggregator with dual-anchored
 *                       documents (issue date) and to-do cards (due date).
 * `archiveTimelineCard` / `restoreTimelineCard` — soft-delete actions.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { DayEnergySnapshot } from "@/types/daySnapshot";
import { berlinDateISO } from "@/lib/time/berlinNow";
import { resolveHistoryEnergySnapshot } from "@/lib/energy/historyEnergy";
import { getEnergyLedgerStateAsService } from "@/server/energyLedger.server";
import {
  buildDocsByDay,
  rebucketForDocNeighbor,
  type DocRegistryRow,
} from "@/lib/timeline/provenanceForRollup";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import { resolveFamilySymbolAssets } from "@/server/symbolResolution.server";

export type DayMetricDef = {
  key: string;
  label: string;
  scaleMin: number;
  scaleMax: number;
  colorway: string;
  isDefault: boolean;
};

export type DayBadge = {
  id: string;
  kind: string;
  icon: string | null;
  color: string | null;
  label: string | null;
  relatedTable: string | null;
  relatedId: string | null;
};

export type TimelineDayRow = {
  dayDate: string; // YYYY-MM-DD
  moodAvg: number | null;
  sleepAvg: number | null;
  eventCount: number;
  documentCount: number;
  logbookCount: number;
  nutritionCount: number;
  plannerCount: number;
  healthCount: number;
  hasClinic: boolean;
  hasHoliday: boolean;
  hasDocument: boolean;
  hasMeltdown: boolean;
  dominantTags: string[];
  summary: string | null;
  badges: DayBadge[];
  /* Epic 9.13 — unified timeline enrichments */
  isFuture: boolean;
  pendingTodoCount: number;
  resolvedTodoCount: number;
  linkedDocumentIds: string[];
  hasMedical: boolean;
  eventSummary: string | null;
  futureAppointmentTitles: string[];
  futureAppointmentCount: number;
  futureItems: Array<{
    id: string;
    title: string;
    notes: string | null;
    kind: "todo" | "appointment" | "reminder" | "milestone";
    dueDate: string | null;
    dueTime: string | null;
    sourceDocumentId: string | null;
  }>;
  /** Tier B — per-day averages for the operator-capable promoted metrics
   *  (weight, height, heart_rate, sleep_score). */
  metricAverages: Record<string, number>;
  /** Tier C — metric keys with at least one observation that day. */
  metricPresence: string[];
  /** Tier B — raw samples per metric key for the day, ordered by observedAt ASC.
   *  Powers multi-entry chips in the timeline rows. */
  metricSamples: Record<
    string,
    Array<{
      id: string;
      observedAt: string;
      valueNumeric: number;
      unit: string | null;
      source: string | null;
      originLabel: string | null;
    }>
  >;
  /** Miniature pictograms of that day's plan — the row reads like a finished
   *  Live card instead of a grey list entry. Max 6, in plan order. */
  planConceptRefs: Array<{ conceptId: string | null; symbol: string | null; isRoutine: boolean }>;
  /** How many plan cards the day actually finished. */
  planDoneCount: number;
  /** Theme selected when this day closed; null for legacy/open days. */
  dominantSymbolSetId: string | null;
  /** Frozen closing energy statement; null for legacy/open days. */
  energySnapshot: DayEnergySnapshot | null;
};

function parseDayEnergySnapshot(value: unknown): DayEnergySnapshot | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.startCharge !== "number" || typeof row.endCharge !== "number") return null;
  const source = row.source;
  if (source !== "manual" && source !== "logbook" && source !== "logbook_health" && source !== "default") return null;
  return {
    startCharge: row.startCharge,
    endCharge: row.endCharge,
    tippingPointId: typeof row.tippingPointId === "string" ? row.tippingPointId : null,
    source,
  };
}

export type ListTimelineInput = {
  accessToken: string;
  fromDate?: string | null;
  toDate?: string | null;
  metricKey?: string;
  includeEmptyDays?: boolean;
  limit?: number;
  futureLookahead?: number;
  /** Phase 1.3 — when set with `metricKey`, the server uses the maximum
   *  lookback window so every historical day containing that metric is
   *  returned (bypasses the standard 180-day pagination cap). */
  metricFilterMode?: boolean;
};

export type ListTimelineResult = {
  days: TimelineDayRow[];
  metrics: DayMetricDef[];
  selectedMetric: string;
  range: { from: string; to: string };
  pivotDate: string;
  /** Phase 3B — exposed so the UI can render the Backfill pill on rows whose dayDate is older than (today - N months). */
  backfillThresholdMonths: number;
};

const DEFAULT_LOOKBACK_DAYS = 180;
/** Standard cap (5 years) for non-metric queries. */
const MAX_LOOKBACK_DAYS = 366 * 5;
/** Extended cap (100 years) used only when a `metricKey` is provided —
 *  supports the "All / Gesamt" preset without uncapping unrelated queries. */
const METRIC_MAX_LOOKBACK_DAYS = 366 * 100;
const DEFAULT_FUTURE_LOOKAHEAD_DAYS = 365;

function isoDay(d: Date) {
  return d.toISOString().slice(0, 10);
}

function emptyRow(dayDate: string, isFuture: boolean): TimelineDayRow {
  return {
    dayDate,
    moodAvg: null,
    sleepAvg: null,
    eventCount: 0,
    documentCount: 0,
    logbookCount: 0,
    nutritionCount: 0,
    plannerCount: 0,
    healthCount: 0,
    hasClinic: false,
    hasHoliday: false,
    hasDocument: false,
    hasMeltdown: false,
    dominantTags: [],
    summary: null,
    badges: [],
    isFuture,
    pendingTodoCount: 0,
    resolvedTodoCount: 0,
    linkedDocumentIds: [],
    hasMedical: false,
    eventSummary: null,
    futureAppointmentTitles: [],
    futureAppointmentCount: 0,
    futureItems: [],
    metricAverages: {},
    metricPresence: [],
    metricSamples: {},
    planConceptRefs: [],
    planDoneCount: 0,
    dominantSymbolSetId: null,
    energySnapshot: null,
  };
}

/** Keys we want as Tier B (operator-capable) per-day averages. Mirror of
 *  `TIER_B_METRIC_KEYS` in `src/lib/timeline/tagRegistry.ts` — kept local so
 *  the server doesn't import a client-leaning lib module. */
const TIER_B_KEYS = new Set(["weight", "height", "heart_rate", "sleep_score"]);

export async function listTimelineDays(
  input: ListTimelineInput,
): Promise<ListTimelineResult> {
  const admin = await getVerifiedAdminFamily(input.accessToken);

  const todayIso = berlinDateISO(new Date());
  const today = new Date(`${todayIso}T12:00:00Z`);
  const bypass = !!(input.metricFilterMode && input.metricKey);
  const cap = input.metricKey ? METRIC_MAX_LOOKBACK_DAYS : MAX_LOOKBACK_DAYS;
  const lookback = bypass
    ? cap
    : Math.min(cap, Math.max(7, input.limit ?? DEFAULT_LOOKBACK_DAYS));
  const lookahead = Math.min(
    MAX_LOOKBACK_DAYS,
    Math.max(0, input.futureLookahead ?? DEFAULT_FUTURE_LOOKAHEAD_DAYS),
  );

  const fromDate =
    input.fromDate ??
    isoDay(new Date(today.getTime() - lookback * 86_400_000));
  const toDate =
    input.toDate ??
    isoDay(new Date(today.getTime() + lookahead * 86_400_000));

  // Metrics
  const { data: metricsRaw } = await supabaseAdmin
    .from("day_metric_definitions")
    .select("metric_key, label, scale_min, scale_max, colorway, is_default, sort_order")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("sort_order", { ascending: true });

  const metrics: DayMetricDef[] = (metricsRaw ?? []).map((m: any) => ({
    key: m.metric_key,
    label: m.label,
    scaleMin: Number(m.scale_min),
    scaleMax: Number(m.scale_max),
    colorway: m.colorway,
    isDefault: m.is_default,
  }));

  if (metrics.length === 0) {
    metrics.push({ key: "mood", label: "Mood", scaleMin: 1, scaleMax: 5, colorway: "mood", isDefault: true });
  }

  const selectedMetric =
    input.metricKey && metrics.some((m) => m.key === input.metricKey)
      ? input.metricKey
      : metrics.find((m) => m.isDefault)?.key ?? metrics[0].key;

  // Day index rows (history side)
  const { data: dayRows, error } = await supabaseAdmin
    .from("day_index")
    .select(
      "day_date, mood_avg, sleep_avg, event_count, document_count, logbook_count, nutrition_count, planner_count, health_count, has_clinic, has_holiday, has_document, has_meltdown, dominant_tags, summary, dominant_symbol_set_id, energy_snapshot",
    )
    .eq("family_id", admin.familyId)
    .gte("day_date", fromDate)
    .lte("day_date", toDate)
    .order("day_date", { ascending: false });

  if (error) throw new Error("timeline-days-load-failed");

  // Day badges (manual + system)
  const { data: badgeRows } = await supabaseAdmin
    .from("day_badges")
    .select("id, day_date, kind, icon, color, label, related_table, related_id")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .gte("day_date", fromDate)
    .lte("day_date", toDate);

  const badgesByDay = new Map<string, DayBadge[]>();
  for (const b of badgeRows ?? []) {
    const key = (b as any).day_date as string;
    const list = badgesByDay.get(key) ?? [];
    list.push({
      id: (b as any).id,
      kind: (b as any).kind,
      icon: (b as any).icon,
      color: (b as any).color,
      label: (b as any).label,
      relatedTable: (b as any).related_table,
      relatedId: (b as any).related_id,
    });
    badgesByDay.set(key, list);
  }

  /* Custom-metrics — per-day averages (Tier B) and presence (Tier C). One
   * pass over `health_observations_daily` for the visible window, joined
   * via `metric_type_id`. We pre-load the small `health_metric_types`
   * lookup table (globals + family rows) so we can resolve type_id → key
   * without an N+1. Medications are excluded — they have their own UI. */
  const [typesRes, dailyObsRes] = await Promise.all([
    (supabaseAdmin as any)
      .from("health_metric_types")
      .select("id, key, category")
      .eq("is_deleted", false)
      .or(`family_id.is.null,family_id.eq.${admin.familyId}`)
      .neq("category", "medication"),
    (supabaseAdmin as any)
      .from("health_observations_daily")
      .select("day, metric_type_id, avg_value, sample_count")
      .eq("family_id", admin.familyId)
      .gte("day", fromDate)
      .lte("day", toDate),
  ]);

  const typeIdToKey = new Map<string, string>();
  for (const t of (typesRes.data ?? []) as any[]) {
    typeIdToKey.set(t.id as string, t.key as string);
  }

  type MetricAgg = { averages: Record<string, number>; presence: Set<string> };
  const metricsByDay = new Map<string, MetricAgg>();
  /* Day-anchor rule: a daily-rollup row with a real `avg_value` is enough
   * to render the day on the timeline, even when `sample_count === 0`
   * (some legacy/manual paths write the rollup directly without backfilling
   * the raw `health_observations`). Raw samples loaded below still win and
   * will override these averages for slow clinical metrics. */
  for (const r of (dailyObsRes.data ?? []) as any[]) {
    const key = typeIdToKey.get(r.metric_type_id as string);
    if (!key) continue;
    const day = r.day as string;
    const sampleCount = Number(r.sample_count ?? 0);
    const avg = r.avg_value == null ? null : Number(r.avg_value);
    const hasValue = avg != null && Number.isFinite(avg);
    if (sampleCount <= 0 && !hasValue) continue;
    const entry =
      metricsByDay.get(day) ?? { averages: {}, presence: new Set<string>() };
    entry.presence.add(key);
    if (TIER_B_KEYS.has(key) && hasValue) {
      entry.averages[key] = avg as number;
    }
    metricsByDay.set(day, entry);
  }

  /* Etappe 4b — miniature pictograms per day. A finished day should read like
   * the completed cards in the Live plan, not like a grey list row, so every
   * row carries the first few plan glyphs plus the number of finished cards.
   * One query for the whole window; parents only ever see their own family. */
  const { data: planRows } = await (supabaseAdmin as any)
    .from("planned_day_items")
    .select(
      "position, symbol, metadata, completed_at, parent_item_id, activity_concept_id, is_routine, is_deleted, planned_days!inner(plan_date, family_id)",
    )
    .eq("planned_days.family_id", admin.familyId)
    .gte("planned_days.plan_date", fromDate)
    .lte("planned_days.plan_date", toDate)
    .eq("is_deleted", false)
    .order("position", { ascending: true });

  const PLAN_ICON_LIMIT = 6;
  const planByDay = new Map<string, { refs: TimelineDayRow["planConceptRefs"]; done: number }>();
  for (const r of (planRows ?? []) as any[]) {
    if (r.parent_item_id) continue; // children live inside their routine card
    const day = r.planned_days?.plan_date as string | undefined;
    if (!day) continue;
    const entry = planByDay.get(day) ?? { refs: [], done: 0 };
    if (r.completed_at) entry.done += 1;
    const glyph =
      (typeof r.symbol === "string" && r.symbol.trim() ? r.symbol : null) ??
      (typeof r.metadata?.symbol === "string" && r.metadata.symbol.trim()
        ? (r.metadata.symbol as string)
        : null);
    if (entry.refs.length < PLAN_ICON_LIMIT) {
      entry.refs.push({ conceptId: typeof r.activity_concept_id === "string" ? r.activity_concept_id : null, symbol: glyph, isRoutine: r.is_routine === true });
    }
    planByDay.set(day, entry);
  }


  /* Epic 9.13 — Future timeline items across the entire window so resolved
   * counts also light up past days that already had their deadline pass. */
  const { data: itemRows } = await (supabaseAdmin as any)
    .from("future_timeline_items")
    .select(
      "id, title, notes, status, due_date, due_time, kind, priority, source_document_id, metadata",
    )
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .not("due_date", "is", null)
    .gte("due_date", fromDate)
    .lte("due_date", toDate);

  type ItemAgg = {
    pending: number;
    resolved: number;
    docIds: Set<string>;
    locations: Map<string, number>;
    titles: Map<string, number>;
    appointmentCount: number;
    appointmentTitles: string[];
    futureItems: TimelineDayRow["futureItems"];
  };
  const itemsByDay = new Map<string, ItemAgg>();
  const allDocIds = new Set<string>();
  for (const it of (itemRows ?? []) as any[]) {
    const date = it.due_date as string;
    const e =
      itemsByDay.get(date) ??
      ({
        pending: 0,
        resolved: 0,
        docIds: new Set<string>(),
        locations: new Map<string, number>(),
        titles: new Map<string, number>(),
        appointmentCount: 0,
        appointmentTitles: [],
        futureItems: [],
      } as ItemAgg);
    if (it.status === "completed") e.resolved += 1;
    else e.pending += 1;
    if (it.source_document_id) {
      e.docIds.add(it.source_document_id);
      allDocIds.add(it.source_document_id);
    }
    const loc =
      typeof it.metadata?.location === "string" ? (it.metadata.location as string) : null;
    if (loc) e.locations.set(loc, (e.locations.get(loc) ?? 0) + 1);
    if (it.kind === "appointment") {
      e.appointmentCount += 1;
      if (typeof it.title === "string" && it.title.trim()) {
        e.appointmentTitles.push(it.title.trim());
      }
    }
    e.futureItems.push({
      id: it.id,
      title: it.title,
      notes: it.notes ?? null,
      kind: it.kind,
      dueDate: it.due_date ?? null,
      dueTime: it.due_time ?? null,
      sourceDocumentId: it.source_document_id ?? null,
    });
    itemsByDay.set(date, e);
  }

  // Pull document titles + types for medical detection / event summary fallback.
  const docMeta = new Map<string, { title: string; documentType: string | null }>();
  if (allDocIds.size > 0) {
    const { data: docs } = await supabaseAdmin
      .from("documents_registry")
      .select("id, title, document_type")
      .in("id", Array.from(allDocIds));
    for (const d of docs ?? []) {
      docMeta.set((d as any).id, {
        title: (d as any).title,
        documentType: (d as any).document_type ?? null,
      });
    }
  }

  for (const [date, agg] of itemsByDay) {
    for (const id of agg.docIds) {
      const meta = docMeta.get(id);
      if (meta) agg.titles.set(meta.title, (agg.titles.get(meta.title) ?? 0) + 1);
    }
  }

  function pickTopLabel(map: Map<string, number>): string | null {
    let best: string | null = null;
    let bestCount = 0;
    for (const [k, v] of map) {
      if (v > bestCount) {
        best = k;
        bestCount = v;
      }
    }
    return best;
  }

  function buildEventSummary(agg: ItemAgg): string | null {
    const total = agg.pending + agg.resolved;
    if (total === 0) return null;
    const label = pickTopLabel(agg.locations) ?? pickTopLabel(agg.titles);
    if (!label) return null;
    if (agg.appointmentCount > 0) {
      return `${label} — ${agg.appointmentCount} Appointment${agg.appointmentCount === 1 ? "" : "s"}`;
    }
    return `${label} — ${total} To-Do${total === 1 ? "" : "s"}`;
  }

  function isMedical(agg: ItemAgg): boolean {
    if (agg.docIds.size === 0) return false;
    // If any linked doc has a "medical-ish" type, mark medical. Empty type also
    // counts as medical because the entire workflow only creates these from
    // the medical pipeline.
    for (const id of agg.docIds) {
      const meta = docMeta.get(id);
      if (!meta) return true;
      const type = (meta.documentType ?? "").toLowerCase();
      if (
        !type ||
        /medical|lab|prescription|referral|imaging|arzt|klinik|rezept|befund|spz/.test(
          type,
        )
      ) {
        return true;
      }
    }
    return false;
  }

  // Build map of historical day rows.
  const historyDays = new Map<string, TimelineDayRow>();
  for (const r of (dayRows ?? []) as any[]) {
    const dayDate = r.day_date as string;
    const isFuture = dayDate > todayIso;
    const synthetic: DayBadge[] = [];
    if (r.has_document) {
      synthetic.push({
        id: `doc-${dayDate}`,
        kind: "document",
        icon: "FileText",
        color: "neutral",
        label: "Document",
        relatedTable: null,
        relatedId: null,
      });
    }
    historyDays.set(dayDate, {
      dayDate,
      moodAvg: r.mood_avg === null ? null : Number(r.mood_avg),
      sleepAvg: r.sleep_avg === null ? null : Number(r.sleep_avg),
      eventCount: r.event_count,
      documentCount: r.document_count,
      logbookCount: r.logbook_count,
      nutritionCount: r.nutrition_count,
      plannerCount: r.planner_count,
      healthCount: r.health_count,
      hasClinic: r.has_clinic,
      hasHoliday: r.has_holiday,
      hasDocument: r.has_document,
      hasMeltdown: r.has_meltdown,
      dominantTags: r.dominant_tags ?? [],
      summary: r.summary ?? null,
      badges: [...(badgesByDay.get(dayDate) ?? []), ...synthetic],
      isFuture,
      pendingTodoCount: 0,
      resolvedTodoCount: 0,
      linkedDocumentIds: [],
      hasMedical: !!r.has_clinic,
      eventSummary: null,
      futureAppointmentTitles: [],
      futureAppointmentCount: 0,
      futureItems: [],
      metricAverages: {},
      metricPresence: [],
      metricSamples: {},
      planConceptRefs: [],
      planDoneCount: 0,
      dominantSymbolSetId: r.dominant_symbol_set_id ?? null,
      energySnapshot: parseDayEnergySnapshot(r.energy_snapshot),

    });
  }

  // Merge / synthesize from items.
  for (const [date, agg] of itemsByDay) {
    let row = historyDays.get(date);
    if (!row) {
      row = emptyRow(date, date > todayIso);
      // Synthesised future days still get a "todo" worth of event count so
      // bucketDays does not collapse them.
      row.eventCount = agg.pending + agg.resolved;
      row.badges = badgesByDay.get(date) ?? [];
    }
    row.pendingTodoCount = agg.pending;
    row.resolvedTodoCount = agg.resolved;
    row.linkedDocumentIds = Array.from(agg.docIds);
    row.hasMedical = row.hasMedical || isMedical(agg);
    row.eventSummary = buildEventSummary(agg);
    row.futureAppointmentTitles = agg.appointmentTitles.slice(0, 3);
    row.futureAppointmentCount = agg.appointmentCount;
    row.futureItems = agg.futureItems;
    historyDays.set(date, row);
  }

  // Merge custom-metric aggregates into every day (existing + synthesised).
  // Days without any observation simply get an empty payload.
  for (const [date, agg] of metricsByDay) {
    let row = historyDays.get(date);
    if (!row) {
      row = emptyRow(date, date > todayIso);
      historyDays.set(date, row);
    }
    row.metricAverages = agg.averages;
    row.metricPresence = Array.from(agg.presence).sort();
  }

  /* Tier B raw samples — split by cadence (Phase 1.3 Hotfix + Data Recovery):
   *   - Slow-cadence clinical metrics (weight, height) → UNCONDITIONALLY widen
   *     to the full clinical lookback (METRIC_MAX_LOOKBACK_DAYS). These are
   *     permanent medical records — the user-visible `fromDate` window must
   *     never truncate historical weight/height. The `health_observations_daily`
   *     rollup loaded above stays as a fallback for days that fall outside the
   *     raw sample window.
   *   - High-frequency streams (heart_rate, sleep_score) → bounded to the last
   *     90 days and capped at 5000 rows defensively. The yellow heatmap still
   *     uses long-window averages from `health_observations_daily`.
   */
  const SLOW_TIER_B = new Set(["weight", "height"]);
  const STREAM_TIER_B = new Set(["heart_rate", "sleep_score"]);
  const slowTypeIds: string[] = [];
  const streamTypeIds: string[] = [];
  const tierBIdToKey = new Map<string, string>();
  for (const [id, key] of typeIdToKey) {
    if (SLOW_TIER_B.has(key)) {
      slowTypeIds.push(id);
      tierBIdToKey.set(id, key);
    } else if (STREAM_TIER_B.has(key)) {
      streamTypeIds.push(id);
      tierBIdToKey.set(id, key);
    }
  }

  const STREAM_WINDOW_DAYS = 90;
  const streamFromIso = (() => {
    const cutoff = new Date(today.getTime() - STREAM_WINDOW_DAYS * 86_400_000);
    return isoDay(cutoff);
  })();
  const streamFrom = streamFromIso > fromDate ? streamFromIso : fromDate;

  // Slow clinical metrics: ignore caller-supplied fromDate. Use a fixed
  // century-back floor so the full medical history is always available for
  // the timeline rows + day drawer, regardless of pagination window.
  const slowFromIso = isoDay(
    new Date(today.getTime() - METRIC_MAX_LOOKBACK_DAYS * 86_400_000),
  );

  const sampleQueries: Promise<{ data: any[] | null }>[] = [];
  if (slowTypeIds.length > 0) {
    sampleQueries.push(
      (supabaseAdmin as any)
        .from("health_observations")
        .select("id, metric_type_id, observed_at, value_numeric, unit, source, origin_label")
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        .in("metric_type_id", slowTypeIds)
        .not("value_numeric", "is", null)
        .gte("observed_at", `${slowFromIso}T00:00:00.000Z`)
        .lte("observed_at", `${toDate}T23:59:59.999Z`)
        .order("observed_at", { ascending: true })
        .limit(5000),
    );
  }
  if (streamTypeIds.length > 0) {
    sampleQueries.push(
      (supabaseAdmin as any)
        .from("health_observations")
        .select("id, metric_type_id, observed_at, value_numeric, unit, source, origin_label")
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        .in("metric_type_id", streamTypeIds)
        .not("value_numeric", "is", null)
        .gte("observed_at", `${streamFrom}T00:00:00.000Z`)
        .lte("observed_at", `${toDate}T23:59:59.999Z`)
        .order("observed_at", { ascending: true })
        .limit(5000),
    );
  }


  /* Provenance co-occurrence — load medical-ish documents in the window
   * (±1 day for timezone-slop tolerance) so the rollup synthesis below and
   * the raw-sample re-bucketing can restore true Google Drive provenance
   * instead of falsely labeling everything "manual". */
  const docFromIso = (() => {
    const t = Date.parse(`${fromDate}T00:00:00.000Z`);
    return Number.isFinite(t)
      ? new Date(t - 86_400_000).toISOString().slice(0, 10)
      : fromDate;
  })();
  const docToIso = (() => {
    const t = Date.parse(`${toDate}T00:00:00.000Z`);
    return Number.isFinite(t)
      ? new Date(t + 86_400_000).toISOString().slice(0, 10)
      : toDate;
  })();
  const docsByDay = await (async () => {
    try {
      const { data } = await (supabaseAdmin as any)
        .from("documents_registry")
        .select("document_date, document_type, title, metadata")
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        .not("document_date", "is", null)
        .gte("document_date", docFromIso)
        .lte("document_date", docToIso);
      const rows: DocRegistryRow[] = ((data ?? []) as any[]).map((d) => ({
        dayDate: d.document_date as string,
        documentType: (d.document_type ?? null) as string | null,
        title: (d.title ?? null) as string | null,
        originLabel:
          (d.metadata && typeof d.metadata.issuer === "string"
            ? (d.metadata.issuer as string)
            : null) ?? null,
      }));
      return buildDocsByDay(rows);
    } catch {
      return new Map<string, { source: "google_drive_ocr"; originLabel: string | null }>();
    }
  })();
  const docDaySet = new Set(docsByDay.keys());

  /* Day-anchor pass: raw `health_observations` are an authoritative
   * presence source. */
  const sampleResults = await Promise.all(sampleQueries);
  for (const res of sampleResults) {
    for (const s of (res.data ?? []) as any[]) {
      const key = tierBIdToKey.get(s.metric_type_id as string);
      if (!key) continue;
      const observedAt = s.observed_at as string;
      const parsedDay = berlinDateISO(new Date(observedAt));
      // Conditional ±1-day re-bucket when observed_at sits near a day
      // boundary AND a medical document exists on the neighbour day.
      const day = rebucketForDocNeighbor(parsedDay, observedAt, docDaySet);
      let row = historyDays.get(day);
      if (!row) {
        row = emptyRow(day, day > todayIso);
        historyDays.set(day, row);
      }
      const bucket = row.metricSamples[key] ?? [];
      bucket.push({
        id: s.id as string,
        observedAt,
        valueNumeric: Number(s.value_numeric),
        unit: (s.unit ?? null) as string | null,
        source: (s.source ?? null) as string | null,
        originLabel: (s.origin_label ?? null) as string | null,
      });
      row.metricSamples[key] = bucket;
    }
  }

  /* Raw-wins promotion: when raw samples exist, they override the daily
   * rollup average for slow clinical metrics (weight, height) so the
   * timeline chip and the day drawer always show the actual measurement
   * with provenance. Days without raw samples keep the rollup average
   * from the merge pass above.
   *
   * Final Polish — Fix 3a: for rollup-only Tier-B days (manual/legacy
   * entries that bypass `health_observations`), synthesize a single
   * `metricSamples` entry stamped `source: "manual"` so the filter chip
   * has provenance to render. Raw samples on the same day always win
   * because they were inserted first. */
  for (const row of historyDays.values()) {
    let sampleCount = 0;
    for (const samples of Object.values(row.metricSamples)) sampleCount += samples.length;
    if (sampleCount > 0) row.healthCount = Math.max(row.healthCount, sampleCount);
    for (const key of SLOW_TIER_B) {
      const samples = row.metricSamples[key];
      if (samples && samples.length > 0) {
        // Samples are ordered observed_at ASC by the query — the last entry is
        // therefore the most recent reading of the day.
        const latest = samples[samples.length - 1];
        const v = Number(latest.valueNumeric);
        if (!Number.isFinite(v)) continue;
        row.metricAverages[key] = v;
        if (!row.metricPresence.includes(key)) row.metricPresence.push(key);
        continue;
      }
      // Rollup-only synthesis (Fix 3a + provenance lookup).
      const rollupAvg = row.metricAverages[key];
      if (typeof rollupAvg !== "number" || !Number.isFinite(rollupAvg)) continue;
      const doc = docsByDay.get(row.dayDate);
      row.metricSamples[key] = [
        {
          id: `rollup:${row.dayDate}:${key}`,
          observedAt: `${row.dayDate}T12:00:00.000Z`,
          valueNumeric: rollupAvg,
          unit: null,
          source: doc ? doc.source : "rollup",
          originLabel: doc ? doc.originLabel : null,
        },
      ];
      if (!row.metricPresence.includes(key)) row.metricPresence.push(key);
    }
    row.metricPresence.sort();
  }





  for (const [day, entry] of planByDay) {
    const row = historyDays.get(day);
    if (!row) continue;
    row.planConceptRefs = entry.refs;
    row.planDoneCount = entry.done;
  }

  // Legacy closed days may predate the rollover snapshot. Reconstruct only
  // rows with concrete evidence, persist once, and return that same immutable
  // statement to both the compact row and its detail drawer.
  const historyRowsNeedingEnergy = Array.from(historyDays.values())
    .filter((row) =>
      row.dayDate < todayIso &&
      !row.energySnapshot &&
      (row.plannerCount > 0 || row.logbookCount > 0 || row.healthCount > 0 || row.eventCount > 0),
    )
    .sort((a, b) => b.dayDate.localeCompare(a.dayDate))
    .slice(0, 30);
  const hydrateEnergy = async (row: TimelineDayRow) => {
    try {
      const energy = await getEnergyLedgerStateAsService(admin.familyId, row.dayDate);
      const resolved = resolveHistoryEnergySnapshot({
        frozen: row.energySnapshot,
        reconstructed: {
          startCharge: energy.startCharge,
          endCharge: energy.endCharge,
          tippingPointId: energy.tippingPointId,
          source: energy.source,
        },
        isClosedDay: true,
      // A timeline row can contain notes or health records without ever having
      // produced an energy account. Do not freeze the ledger's neutral default
      // as if it were a measured historical value.
      hasDayEvidence: energy.source !== "default" || energy.items.length > 0,
      });
      if (!resolved) return;
      const { data: persisted } = await (supabaseAdmin as any)
        .from("day_index")
        .update({ energy_snapshot: resolved, updated_at: new Date().toISOString() })
        .eq("family_id", admin.familyId)
        .eq("day_date", row.dayDate)
        .is("energy_snapshot", null)
        .select("energy_snapshot")
        .maybeSingle();
      row.energySnapshot = parseDayEnergySnapshot(persisted?.energy_snapshot) ?? resolved;
    } catch {
      // A missing legacy statement must never make the timeline unavailable.
      row.energySnapshot = null;
    }
  };
  for (let offset = 0; offset < historyRowsNeedingEnergy.length; offset += 6) {
    await Promise.all(historyRowsNeedingEnergy.slice(offset, offset + 6).map(hydrateEnergy));
  }

  const days: TimelineDayRow[] = Array.from(historyDays.values()).sort((a, b) =>
    a.dayDate < b.dayDate ? 1 : a.dayDate > b.dayDate ? -1 : 0,
  );




  // Phase 3B — surface the family's backfill threshold so the timeline
  // can flag OCR rows older than that boundary with a "Backfill" pill.
  let backfillThresholdMonths = 6;
  try {
    const { data: fs } = await (supabaseAdmin as any)
      .from("family_settings")
      .select("backfill_threshold_months")
      .eq("family_id", admin.familyId)
      .maybeSingle();
    if (fs && typeof fs.backfill_threshold_months === "number") {
      backfillThresholdMonths = fs.backfill_threshold_months;
    }
  } catch {
    /* default 6 */
  }

  return {
    days,
    metrics,
    selectedMetric,
    range: { from: fromDate, to: toDate },
    pivotDate: todayIso,
    backfillThresholdMonths,
  };
}

/* ------------------------------------------------------------------ */
/* Daily drawer aggregator                                             */
/* ------------------------------------------------------------------ */

export type TimelineCardKind =
  | "document"
  | "logbook"
  | "nutrition"
  | "health"
  | "medication"
  | "plan";

export type TimelineCard = {
  id: string;
  kind: TimelineCardKind;
  title: string;
  subtitle: string | null;
  body: string | null;
  occurredAt: string | null;
  isArchived: boolean;
  metadata: { [key: string]: string | number | boolean | null | string[] };
  /** For Visual Plan: AAC symbol image URL (same-origin proxy). */
  symbolUrl?: string | null;
  symbolAlt?: string | null;
};

export type TimelineColumn = {
  kind: TimelineCardKind;
  label: string;
  cards: TimelineCard[];
};

export type GetDayInput = {
  accessToken: string;
  dayDate: string; // YYYY-MM-DD
  includeArchived?: boolean;
};

export type GetDayResult = {
  dayDate: string;
  columns: TimelineColumn[];
};

const COLUMN_ORDER: TimelineCardKind[] = [
  "document",
  "logbook",
  "nutrition",
  "health",
  "medication",
  "plan",
];

const COLUMN_LABEL: Record<TimelineCardKind, string> = {
  document: "Documents",
  logbook: "Logbook",
  nutrition: "Nutrition",
  health: "Health",
  medication: "Medications",
  plan: "Visual Plan",
};

function symbolProxyUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  // Same-origin proxy declared in src/routes/api/symbol-asset.$.ts
  return `/api/symbol-asset/${storagePath}`;
}

export async function getTimelineDay(input: GetDayInput): Promise<GetDayResult> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const day = input.dayDate;
  
  const includeArchived = !!input.includeArchived;

  const archivedFilter = (q: any) =>
    includeArchived ? q : q.eq("is_deleted", false);

  // Documents (issue-date anchor)
  const docsQ = supabaseAdmin
    .from("documents_registry")
    .select(
      "id, title, document_type, document_date, storage_path, mime_type, created_at, is_deleted",
    )
    .eq("family_id", admin.familyId)
    .or(`document_date.eq.${day},and(document_date.is.null,created_at.gte.${day}T00:00:00,created_at.lt.${day}T23:59:59)`);

  // Logbook
  const logQ = supabaseAdmin
    .from("daily_logbook_entries")
    .select("id, entry_date, sleep_rating, mood_rating, notes, created_at, is_deleted")
    .eq("family_id", admin.familyId)
    .eq("entry_date", day);

  // Nutrition
  const nutQ = supabaseAdmin
    .from("nutrition_logs")
    .select("id, log_date, tag_keys, metadata, created_at, is_deleted")
    .eq("family_id", admin.familyId)
    .eq("log_date", day);

  // Health — query a ±1 day UTC window then filter to Berlin-local `day` so
  // entries logged just after midnight Berlin (still previous-day UTC) land
  // on the correct drawer. Matches the row aggregation in listTimelineDays.
  const prevDay = isoDay(new Date(new Date(`${day}T00:00:00.000Z`).getTime() - 86_400_000));
  const dayAfter = isoDay(new Date(new Date(`${day}T00:00:00.000Z`).getTime() + 2 * 86_400_000));
  const healthQ = supabaseAdmin
    .from("health_observations")
    .select(
      "id, observed_at, value_text, value_numeric, unit, source, origin_label, metric_type_id, is_deleted",
    )
    .eq("family_id", admin.familyId)
    .gte("observed_at", `${prevDay}T00:00:00.000Z`)
    .lt("observed_at", `${dayAfter}T00:00:00.000Z`);

  // Planner items — v4 Slice C reads Store B (`planned_day_items`) via the
  // `planned_days(plan_date)` join. Store A (`planner_items`) is decommissioned.
  const planQ = (supabaseAdmin as any)
    .from("planned_day_items")
    .select(
      "id, day_segment, position, start_time, end_time, completed_at, activity_concept_id, is_deleted, planned_days!inner(plan_date)",
    )
    .eq("family_id", admin.familyId)
    .eq("planned_days.plan_date", day)
    .order("day_segment", { ascending: true })
    .order("position", { ascending: true });

  /* Epic 9.13 — Future to-do cards anchored on due_date. */
  const todoQ = (supabaseAdmin as any)
    .from("future_timeline_items")
    .select(
      "id, title, notes, status, due_date, due_time, priority, kind, source_document_id, resolution_storage_path, metadata, created_at",
    )
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .eq("due_date", day)
    .not("source_document_id", "is", null);

  const [docs, logs, nut, health, plan, todos] = await Promise.all([
    archivedFilter(docsQ),
    archivedFilter(logQ),
    archivedFilter(nutQ),
    archivedFilter(healthQ),
    archivedFilter(planQ),
    todoQ,
  ]);

  /* Epic 9.14 — Dual anchoring: when future days have to-dos, also surface
   * the parent documents_registry rows at the top of the Documents column. */
  const todoDocIds = Array.from(
    new Set(
      ((todos.data ?? []) as any[])
        .map((t) => t.source_document_id as string | null)
        .filter((id): id is string => !!id),
    ),
  );
  const existingDocIds = new Set(((docs.data ?? []) as any[]).map((d) => d.id as string));
  const extraDocIds = todoDocIds.filter((id) => !existingDocIds.has(id));
  let parentDocs: any[] = [];
  if (extraDocIds.length > 0) {
    const { data: pd } = await (supabaseAdmin as any)
      .from("documents_registry")
      .select(
        "id, title, document_type, document_date, storage_path, mime_type, created_at, is_deleted",
      )
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .in("id", extraDocIds);
    parentDocs = pd ?? [];
  }

  // Concept + symbol asset lookups for the planner column
  const conceptIds = Array.from(
    new Set(((plan.data ?? []) as any[]).map((p) => p.activity_concept_id).filter(Boolean)),
  );
  const conceptMap = new Map<string, { label: string; concept_key: string }>();
  const symbolMap = new Map<string, { storage_path: string; alt_text: string }>();
  if (conceptIds.length > 0) {
    // Subscribed themes keep their artwork under the theme owner, so the
    // shared resolver decides which image belongs to each activity.
    const [conceptsRes, resolution] = await Promise.all([
      supabaseAdmin
        .from("activity_concepts")
        .select("id, label, concept_key")
        .in("id", conceptIds),
      resolveFamilySymbolAssets(admin.familyId),
    ]);
    for (const c of conceptsRes.data ?? [])
      conceptMap.set((c as any).id, { label: (c as any).label, concept_key: (c as any).concept_key });
    for (const cid of conceptIds as string[]) {
      const entry = resolution.byConceptId.get(cid);
      if (!entry?.row.storage_path) continue;
      symbolMap.set(cid, {
        storage_path: entry.row.storage_path,
        alt_text: entry.row.alt_text ?? "",
      });
    }
  }

  // Filter the wide-window result down to the Berlin-local day so the drawer
  // exactly matches the row aggregation.
  const healthRows = ((health.data ?? []) as any[]).filter(
    (h) => berlinDateISO(new Date(h.observed_at as string)) === day,
  );

  // Health metric type labels
  const metricTypeIds = Array.from(
    new Set(healthRows.map((h) => h.metric_type_id).filter(Boolean)),
  );
  const metricLabels = new Map<
    string,
    { label: string; unit: string | null; category: string | null }
  >();
  if (metricTypeIds.length > 0) {
    const { data: mt } = await supabaseAdmin
      .from("health_metric_types")
      .select("id, label, unit, category")
      .in("id", metricTypeIds);
    for (const m of mt ?? [])
      metricLabels.set((m as any).id, {
        label: (m as any).label,
        unit: (m as any).unit,
        category: (m as any).category ?? null,
      });
  }

  const columns: TimelineColumn[] = COLUMN_ORDER.map((k) => ({
    kind: k,
    label: COLUMN_LABEL[k],
    cards: [],
  }));
  const byKind = new Map(columns.map((c) => [c.kind, c]));

  /* Epic 9.14 — Parent documents from to-dos render at the very top so the
   * source document is always one tap away on a future day. */
  for (const d of parentDocs) {
    byKind.get("document")!.cards.push({
      id: d.id,
      kind: "document",
      title: d.title,
      subtitle: `Quelle · ${d.document_date ?? "Dokument"}`,
      body: null,
      occurredAt: d.document_date ?? d.created_at,
      isArchived: !!d.is_deleted,
      metadata: {
        cardVariant: "document",
        documentId: d.id,
        storagePath: d.storage_path,
        mimeType: d.mime_type,
        isParentDoc: true,
      },
    });
  }

  /* Epic 9.13 — Pending to-dos render under the parent doc(s). */
  const todoRows = ((todos.data ?? []) as any[]).slice().sort((a, b) => {
    const ap = a.status === "completed" ? 1 : 0;
    const bp = b.status === "completed" ? 1 : 0;
    if (ap !== bp) return ap - bp;
    return (a.due_time ?? "").localeCompare(b.due_time ?? "");
  });
  for (const t of todoRows) {
    const resolved = t.status === "completed";
    byKind.get("document")!.cards.push({
      id: `todo-${t.id}`,
      kind: "document",
      title: t.title,
      subtitle: resolved
        ? "Erledigt · Dokument hinterlegt"
        : t.due_time
          ? `Fällig ${t.due_time}`
          : "To-Do",
      body: t.notes ?? null,
      occurredAt: t.created_at,
      isArchived: false,
      metadata: {
        cardVariant: resolved ? "document" : "todo",
        documentId: t.source_document_id,
        todoItemId: t.id,
        resolved,
        priority: t.priority,
        kind: t.kind,
        dueTime: t.due_time ?? null,
        dueDate: t.due_date ?? null,
      },
    });
  }

  for (const d of (docs.data ?? []) as any[]) {
    byKind.get("document")!.cards.push({
      id: d.id,
      kind: "document",
      title: d.title,
      subtitle: d.document_type ?? d.mime_type,
      body: null,
      occurredAt: d.document_date ?? d.created_at,
      isArchived: !!d.is_deleted,
      metadata: {
        cardVariant: "document",
        documentId: d.id,
        storagePath: d.storage_path,
        mimeType: d.mime_type,
      },
    });
  }

  for (const l of (logs.data ?? []) as any[]) {
    const ratings: string[] = [];
    if (l.sleep_rating !== null) ratings.push(`Sleep ${l.sleep_rating}/5`);
    if (l.mood_rating !== null) ratings.push(`Mood ${l.mood_rating}/5`);
    byKind.get("logbook")!.cards.push({
      id: l.id,
      kind: "logbook",
      title: ratings.join(" · ") || "Logbook entry",
      subtitle: null,
      body: l.notes ?? null,
      occurredAt: l.created_at,
      isArchived: !!l.is_deleted,
      metadata: { sleepRating: l.sleep_rating, moodRating: l.mood_rating },
    });
  }

  for (const n of (nut.data ?? []) as any[]) {
    const tags: string[] = n.tag_keys ?? [];
    byKind.get("nutrition")!.cards.push({
      id: n.id,
      kind: "nutrition",
      title: tags.length > 0 ? tags.join(", ") : "Meal",
      subtitle: null,
      body: typeof n.metadata?.notes === "string" ? n.metadata.notes : null,
      occurredAt: n.created_at,
      isArchived: !!n.is_deleted,
      metadata: { tags },
    });
  }

  for (const h of healthRows) {
    const mt = metricLabels.get(h.metric_type_id);
    const isMedication = mt?.category === "medication";
    const value =
      h.value_numeric !== null
        ? `${h.value_numeric}${h.unit ?? mt?.unit ?? ""}`
        : (h.value_text ?? "—");
    const targetKind: TimelineCardKind = isMedication ? "medication" : "health";
    byKind.get(targetKind)!.cards.push({
      id: h.id,
      kind: targetKind,
      title: mt?.label ?? (isMedication ? "Medication" : "Health"),
      subtitle: value,
      body: null,
      occurredAt: h.observed_at,
      isArchived: !!h.is_deleted,
      metadata: {
        source: h.source ?? null,
        originLabel: h.origin_label ?? null,
      },
    });
  }

  for (const p of (plan.data ?? []) as any[]) {
    const concept = conceptMap.get(p.activity_concept_id);
    const sym = symbolMap.get(p.activity_concept_id);
    const status = p.completed_at ? "completed" : "scheduled";
    byKind.get("plan")!.cards.push({
      id: p.id,
      kind: "plan",
      title: concept?.label ?? "Activity",
      subtitle:
        [p.day_segment, p.start_time].filter(Boolean).join(" · ") || null,
      body: status === "completed" ? "Completed" : status,
      occurredAt: p.completed_at ?? day,
      isArchived: !!p.is_deleted,
      metadata: { status, daySegment: p.day_segment, position: p.position },
      symbolUrl: symbolProxyUrl(sym?.storage_path),
      symbolAlt: sym?.alt_text ?? concept?.label ?? null,
    });
  }

  return { dayDate: day, columns };
}

/* ------------------------------------------------------------------ */
/* Card archive / restore                                              */
/* ------------------------------------------------------------------ */

const ARCHIVE_TABLE: Record<TimelineCardKind, string | null> = {
  document: "documents_registry",
  logbook: "daily_logbook_entries",
  nutrition: "nutrition_logs",
  health: "health_observations",
  medication: "health_observations",
  plan: "planned_day_items",
};

export async function archiveTimelineCard(input: {
  accessToken: string;
  cardId: string;
  cardKind: TimelineCardKind;
  archive: boolean;
}) {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const table = ARCHIVE_TABLE[input.cardKind];
  if (!table) throw new Error("card-kind-unsupported");

  const { error } = await supabaseAdmin
    .from(table as any)
    .update({ is_deleted: input.archive, updated_at: new Date().toISOString() })
    .eq("id", input.cardId)
    .eq("family_id", admin.familyId);

  if (error) throw new Error("card-archive-failed");
  return { ok: true };
}
