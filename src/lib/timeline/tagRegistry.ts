/**
 * Phase 3 → Custom metrics — Timeline tag/filter registry.
 *
 * Static built-ins:
 *  - `SYNTHETIC_TAGS` — boolean presence flags derived from `DayRow`
 *    (meltdown, clinic, holiday, document, medical, planner).
 *  - `NUMERIC_TAGS` — historic numeric metrics that already have per-day
 *    aggregates in `day_index` (mood, sleep).
 *
 * Dynamic universe is assembled by `buildTagBar()` which fans in:
 *  - concept tags from `DayRow.dominantTags`
 *  - DB metric rows from `listFilterableMetricsFn`
 *
 * Tier A (mood, sleep) and Tier B (weight, height, heart_rate, sleep_score)
 * are operator-filterable via the deep-filter drawer. Everything else surfaces
 * as a presence-only chip (Tier C — gear icon hidden).
 */
import {
  Activity as ActivityIcon,
  AlertTriangle,
  Droplets,
  FileText,
  Heart,
  Moon,
  Plane,
  Ruler,
  Smile,
  Sparkles,
  Stethoscope,
  Weight as WeightIcon,
  Wind,
  type LucideIcon,
} from "lucide-react";

export type FilterOp = "gte" | "lte" | "gt" | "lt" | "eq";

export type TagKind = "boolean" | "numeric" | "concept";

export type TagDef = {
  id: string;
  label: string;
  labelKey?: string;
  kind: TagKind;
  icon: LucideIcon;
  /** Tier — A/B (operator-capable) vs C (presence-only chip). */
  tier?: "A" | "B" | "C";
  /** Only meaningful for numeric — bounds for the wheel picker. */
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
};

export const SYNTHETIC_TAGS: TagDef[] = [
  { id: "meltdown", label: "Meltdown", labelKey: "meltdown", kind: "boolean", icon: AlertTriangle },
  { id: "clinic", label: "Clinic", labelKey: "clinic", kind: "boolean", icon: Stethoscope },
  { id: "holiday", label: "Holiday", labelKey: "holiday", kind: "boolean", icon: Plane },
  { id: "document", label: "Document", labelKey: "document", kind: "boolean", icon: FileText },
  { id: "medical", label: "Medical", labelKey: "medical", kind: "boolean", icon: Heart },
  { id: "planner", label: "Planned", labelKey: "planner", kind: "boolean", icon: ActivityIcon },
];

/** Tier A — full operator support (day_index has per-day averages). */
export const NUMERIC_TAGS: TagDef[] = [
  {
    id: "mood",
    label: "Mood",
    labelKey: "mood",
    kind: "numeric",
    icon: Smile,
    tier: "A",
    min: 1,
    max: 10,
    step: 1,
  },
  {
    id: "sleep",
    label: "Sleep",
    labelKey: "sleep",
    kind: "numeric",
    icon: Moon,
    tier: "A",
    min: 0,
    max: 12,
    step: 1,
    unit: "h",
  },
];

/** Tier B — DB metrics promoted to operator-capable via per-day averages
 *  computed server-side in `listTimelineDays`. */
export const TIER_B_METRIC_KEYS: ReadonlySet<string> = new Set([
  "weight",
  "height",
  "heart_rate",
  "sleep_score",
]);

const TIER_B_DEFS: Record<string, Omit<TagDef, "id" | "label">> = {
  weight: { kind: "numeric", icon: WeightIcon, tier: "B", min: 0, max: 200, step: 1, unit: "kg" },
  height: { kind: "numeric", icon: Ruler, tier: "B", min: 0, max: 220, step: 1, unit: "cm" },
  heart_rate: { kind: "numeric", icon: Heart, tier: "B", min: 30, max: 220, step: 1, unit: "bpm" },
  sleep_score: { kind: "numeric", icon: Moon, tier: "B", min: 0, max: 100, step: 1 },
};

const CATEGORY_ICON: Record<string, LucideIcon> = {
  vital: Heart,
  bodily: Droplets,
  growth: Ruler,
  custom: Sparkles,
};

function iconForDbMetric(key: string, category: string | null): LucideIcon {
  if (key === "spo2") return Wind;
  if (key === "respiratory_rate") return Wind;
  if (key === "head_circumference") return Ruler;
  if (key === "bowel_movement") return Droplets;
  if (key === "glucose") return Droplets;
  if (category && CATEGORY_ICON[category]) return CATEGORY_ICON[category];
  return Sparkles;
}

export const BUILT_IN_TAGS: TagDef[] = [...SYNTHETIC_TAGS, ...NUMERIC_TAGS];

export function findTagDef(id: string): TagDef | null {
  return BUILT_IN_TAGS.find((t) => t.id === id) ?? null;
}

/* ------------------------------------------------------------------ */
/* Dynamic builder                                                    */
/* ------------------------------------------------------------------ */

export type DbMetric = {
  key: string;
  label: string;
  category: string | null;
  unit: string | null;
};

/**
 * Compose the chip list rendered by `TimelineTagBar`. Pure & deterministic
 * so it can be unit-tested without React.
 *
 *   1. Synthetic boolean chips
 *   2. Tier A numeric chips (mood, sleep)
 *   3. Tier B promoted chips (weight, height, heart_rate, sleep_score) —
 *      keyed by DB row when present, otherwise the static fallback so the
 *      bar still shows them before the DB query resolves.
 *   4. Remaining DB metrics as Tier C presence-only chips.
 *   5. Concept tags from `dominantTags`.
 *
 * Mood/sleep are always kept as Tier A regardless of what the DB returns —
 * the DB row for those metrics is metadata, not the filter source.
 */
export function buildTagBar(input: {
  conceptTags: readonly string[];
  dbMetrics: readonly DbMetric[];
}): TagDef[] {
  const seen = new Set<string>();
  const out: TagDef[] = [];

  for (const t of SYNTHETIC_TAGS) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
  }
  for (const t of NUMERIC_TAGS) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
  }

  const byKey = new Map(input.dbMetrics.map((m) => [m.key, m]));

  for (const key of TIER_B_METRIC_KEYS) {
    if (seen.has(key)) continue;
    const def = TIER_B_DEFS[key];
    if (!def) continue;
    const dbRow = byKey.get(key);
    const label = dbRow?.label ?? key;
    const unit = dbRow?.unit ?? def.unit;
    out.push({ ...def, id: key, label, unit });
    seen.add(key);
  }

  for (const m of input.dbMetrics) {
    if (seen.has(m.key)) continue;
    seen.add(m.key);
    out.push({
      id: m.key,
      label: m.label,
      kind: "numeric",
      tier: "C",
      icon: iconForDbMetric(m.key, m.category),
      unit: m.unit ?? undefined,
    });
  }

  for (const id of input.conceptTags) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label: id, kind: "concept", icon: Sparkles });
  }

  return out;
}

/** Returns true when the chip should expose the deep-filter gear icon. */
export function supportsDeepFilter(tag: TagDef): boolean {
  return tag.kind === "numeric" && (tag.tier === "A" || tag.tier === "B");
}

export type ActiveCondition = {
  tagId: string;
  op: FilterOp;
  value: number;
};

/** Parse the URL `cond` array (`"mood:gte:7"`) into typed conditions. */
export function parseConditions(raw: string[]): ActiveCondition[] {
  const out: ActiveCondition[] = [];
  for (const s of raw) {
    const parts = s.split(":");
    if (parts.length !== 3) continue;
    const [tagId, op, vRaw] = parts;
    const v = Number(vRaw);
    if (!tagId || !isOp(op) || !Number.isFinite(v)) continue;
    out.push({ tagId, op, value: v });
  }
  return out;
}

export function serializeCondition(c: ActiveCondition): string {
  return `${c.tagId}:${c.op}:${c.value}`;
}

function isOp(s: string): s is FilterOp {
  return s === "gte" || s === "lte" || s === "gt" || s === "lt" || s === "eq";
}
