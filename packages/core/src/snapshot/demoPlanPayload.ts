/**
 * Pure payload builders for the public-demo day materialization.
 *
 * These exist as a separate, dependency-free module so the DB-legal value
 * sets are unit-testable. The `planned_days` table carries a validation
 * trigger (`validate_planned_day_date`) that hard-rejects any status outside
 * `draft|active|archived` and any source outside `manual|ai|cron`, so
 * provenance ("this row was materialized by the demo publisher") must live in
 * `metadata`, never in `status` / `source`.
 */

export const PLANNED_DAY_STATUSES = ["draft", "active", "archived"] as const;
export const PLANNED_DAY_SOURCES = ["manual", "ai", "cron"] as const;

export type PlannedDayStatus = (typeof PLANNED_DAY_STATUSES)[number];
export type PlannedDaySource = (typeof PLANNED_DAY_SOURCES)[number];

/** Marker written into `metadata.origin` on every demo-published row. */
export const DEMO_PROVISION_ORIGIN = "public-demo-provision";

export const DEMO_DAY_SEGMENTS = [
  "morning",
  "late_morning",
  "noon",
  "afternoon",
  "evening",
] as const;
export type DemoDaySegment = (typeof DEMO_DAY_SEGMENTS)[number];

/**
 * Map a `HH:MM[:SS]` wall clock onto a day segment.
 * Blocks without a time fall back to the previous block's segment (handled by
 * the caller) or `morning`.
 */
export function segmentFromStartTime(
  startTime: string | null | undefined,
  fallback: DemoDaySegment = "morning",
): DemoDaySegment {
  if (!startTime) return fallback;
  const hour = Number(startTime.slice(0, 2));
  if (!Number.isFinite(hour)) return fallback;
  if (hour < 10) return "morning";
  if (hour < 12) return "late_morning";
  if (hour < 14) return "noon";
  if (hour < 17) return "afternoon";
  return "evening";
}

export type DemoPlannedDayPayload = {
  family_id: string;
  plan_date: string;
  status: PlannedDayStatus;
  source: PlannedDaySource;
  template_id: string;
  day_type: string;
  metadata: { origin: string; template_id: string };
};

export function buildDemoPlannedDayPayload(input: {
  familyId: string;
  planDate: string;
  templateId: string;
}): DemoPlannedDayPayload {
  return {
    family_id: input.familyId,
    plan_date: input.planDate,
    status: "active",
    source: "manual",
    template_id: input.templateId,
    day_type: "standard",
    metadata: { origin: DEMO_PROVISION_ORIGIN, template_id: input.templateId },
  };
}

export type DemoTemplateBlock = {
  activity_concept_id: string | null;
  start_time: string | null;
  end_time: string | null;
  position: number | null;
  title: string | null;
};

export type DemoPlannedItemPayload = {
  family_id: string;
  planned_day_id: string;
  position: number;
  day_segment: DemoDaySegment;
  activity_concept_id: string | null;
  concept_key: string | null;
  label: string;
  start_time: string | null;
  start_time_is_fixed: boolean;
  end_time: string | null;
  source: PlannedDaySource;
  is_locked: boolean;
  metadata: { origin: string };
};

export function buildDemoPlannedItemPayloads(input: {
  familyId: string;
  plannedDayId: string;
  blocks: DemoTemplateBlock[];
  conceptById: Map<string, { concept_key: string | null; label: string | null }>;
}): DemoPlannedItemPayload[] {
  let lastSegment: DemoDaySegment = "morning";
  return input.blocks.map((block, index) => {
    const concept = block.activity_concept_id
      ? input.conceptById.get(block.activity_concept_id)
      : undefined;
    const segment = segmentFromStartTime(block.start_time, lastSegment);
    lastSegment = segment;
    return {
      family_id: input.familyId,
      planned_day_id: input.plannedDayId,
      position: block.position ?? index,
      day_segment: segment,
      activity_concept_id: block.activity_concept_id,
      concept_key: concept?.concept_key ?? null,
      label: block.title ?? concept?.label ?? "Aktivität",
      start_time: block.start_time,
      start_time_is_fixed: !!block.start_time,
      end_time: block.end_time,
      source: "manual",
      is_locked: true,
      metadata: { origin: DEMO_PROVISION_ORIGIN },
    };
  });
}

/* ------------------------------------------------------------------ *
 * Snapshot-copy path (Phase 3)
 *
 * The demo day is no longer materialized from day templates — templates
 * can be empty or orphaned. Instead the real `planned_days` /
 * `planned_day_items` rows travel through the snapshot pipeline and are
 * remapped here. Foreign keys are resolved by STABLE KEY (`concept_key`)
 * rather than by source UUID, so a failed lookup can never write a
 * cross-tenant id into the demo tenant.
 * ------------------------------------------------------------------ */

export type SnapshotPlannedDayRow = {
  id?: string | null;
  plan_date?: string | null;
  day_type?: string | null;
};

export type SnapshotPlannedItemRow = {
  id?: string | null;
  planned_day_id?: string | null;
  activity_concept_id?: string | null;
  concept_key?: string | null;
  position?: number | null;
  day_segment?: string | null;
  start_time?: string | null;
  start_time_is_fixed?: boolean | null;
  end_time?: string | null;
  min_duration_seconds?: number | null;
  estimated_duration_minutes?: number | null;
  cognitive_load?: number | null;
  parent_item_id?: string | null;
  is_routine?: boolean | null;
  routine_color?: string | null;
  symbol?: string | null;
  label?: string | null;
};

export type DemoSnapshotDayPayload = {
  family_id: string;
  plan_date: string;
  status: PlannedDayStatus;
  source: PlannedDaySource;
  day_type: string;
  metadata: { origin: string; source_plan_date: string | null };
};

export function buildSnapshotDayPayload(input: {
  familyId: string;
  planDate: string;
  row: SnapshotPlannedDayRow | null | undefined;
}): DemoSnapshotDayPayload {
  return {
    family_id: input.familyId,
    plan_date: input.planDate,
    status: "active",
    source: "manual",
    day_type: input.row?.day_type ?? "standard",
    metadata: {
      origin: DEMO_PROVISION_ORIGIN,
      source_plan_date: input.row?.plan_date ?? null,
    },
  };
}

export type DemoSnapshotItemPayload = {
  id: string;
  family_id: string;
  planned_day_id: string;
  position: number;
  day_segment: DemoDaySegment;
  activity_concept_id: string | null;
  concept_key: string | null;
  label: string;
  symbol: string | null;
  start_time: string | null;
  start_time_is_fixed: boolean;
  end_time: string | null;
  min_duration_seconds: number;
  estimated_duration_minutes: number | null;
  cognitive_load: number | null;
  parent_item_id: string | null;
  is_routine: boolean;
  routine_color: string | null;
  source: PlannedDaySource;
  is_locked: boolean;
  metadata: { origin: string };
};

export type RemapSnapshotItemsResult = {
  payloads: DemoSnapshotItemPayload[];
  warnings: string[];
};

function coerceSegment(
  value: string | null | undefined,
  startTime: string | null | undefined,
  fallback: DemoDaySegment,
): DemoDaySegment {
  if (value && (DEMO_DAY_SEGMENTS as readonly string[]).includes(value)) {
    return value as DemoDaySegment;
  }
  return segmentFromStartTime(startTime, fallback);
}

/**
 * Remap snapshot plan items into demo-tenant payloads.
 *
 * Unresolvable references are NULLED and reported as warnings — never
 * written through with the source tenant's UUID.
 */
export function remapSnapshotPlanItems(input: {
  familyId: string;
  plannedDayId: string;
  rows: SnapshotPlannedItemRow[];
  /** demo-tenant `activity_concepts.id` keyed by stable `concept_key`. */
  conceptIdByKey: Map<string, string>;
  newId?: () => string;
}): RemapSnapshotItemsResult {
  const warnings: string[] = [];
  const newId = input.newId ?? (() => crypto.randomUUID());
  const rows = [...input.rows].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0),
  );

  const idMap = new Map<string, string>();
  for (const row of rows) {
    if (typeof row.id === "string" && row.id.length > 0) {
      idMap.set(row.id, newId());
    }
  }

  let lastSegment: DemoDaySegment = "morning";
  const payloads = rows.map((row, index) => {
    const mappedId =
      (typeof row.id === "string" ? idMap.get(row.id) : undefined) ?? newId();

    let conceptId: string | null = null;
    const key = row.concept_key ?? null;
    if (key) {
      conceptId = input.conceptIdByKey.get(key) ?? null;
      if (!conceptId) warnings.push(`plan-item-concept-unmapped:${key}`);
    } else if (row.activity_concept_id) {
      warnings.push(`plan-item-concept-key-missing:${row.activity_concept_id}`);
    }

    let parentId: string | null = null;
    if (row.parent_item_id) {
      parentId = idMap.get(row.parent_item_id) ?? null;
      if (!parentId) warnings.push(`plan-item-parent-unmapped:${row.parent_item_id}`);
    }

    const segment = coerceSegment(row.day_segment, row.start_time, lastSegment);
    lastSegment = segment;

    const startTime = row.start_time ?? null;

    return {
      id: mappedId,
      family_id: input.familyId,
      planned_day_id: input.plannedDayId,
      position: row.position ?? index,
      day_segment: segment,
      activity_concept_id: conceptId,
      concept_key: key,
      label: row.label && row.label.trim().length > 0 ? row.label : "Aktivität",
      symbol: row.symbol ?? null,
      start_time: startTime,
      start_time_is_fixed: startTime ? true : false,
      end_time: row.end_time ?? null,
      min_duration_seconds: row.min_duration_seconds ?? 0,
      estimated_duration_minutes: row.estimated_duration_minutes ?? null,
      cognitive_load: row.cognitive_load ?? null,
      parent_item_id: parentId,
      is_routine: row.is_routine ?? false,
      routine_color: row.routine_color ?? null,
      source: "manual" as PlannedDaySource,
      is_locked: true,
      metadata: { origin: DEMO_PROVISION_ORIGIN },
    };
  });

  return { payloads, warnings };
}

/**
 * Drop rows whose required parent FK could not be remapped, instead of
 * writing a foreign-tenant UUID through. Returns the surviving rows plus a
 * warning per dropped row.
 */
export function partitionRowsByRequiredFk<T extends Record<string, unknown>>(input: {
  table: string;
  rows: T[];
  columns: readonly string[];
  isMapped: (value: string) => boolean;
}): { kept: T[]; dropped: T[]; warnings: string[] } {
  const kept: T[] = [];
  const dropped: T[] = [];
  const warnings: string[] = [];
  for (const row of input.rows) {
    const bad = input.columns.find((col) => {
      const value = row[col];
      return typeof value === "string" && value.length > 0 && !input.isMapped(value);
    });
    if (bad) {
      dropped.push(row);
      warnings.push(`${input.table}:orphan-${bad}`);
    } else {
      kept.push(row);
    }
  }
  return { kept, dropped, warnings };
}
