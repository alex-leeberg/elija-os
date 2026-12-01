/**
 * resolveItemDisplay — what a planned row SHOWS (name, picture key, energy).
 *
 * Plans and templates point at an activity; history keeps a picture of "then".
 * Order:
 *   1. history snapshot      — only for finished / vetoed rows (frozen past)
 *   2. deliberate override   — a parent changed this field for this one day
 *   3. current activity      — the living definition
 *   4. stored copy           — legacy fallback (unlinked rows, old history)
 *
 * Energy keeps its own order (item override > concept): an item-level
 * `energy_step_v2` is only written by an explicit parent edit.
 * Pure: no IO, no React.
 */

export const OVERRIDABLE_FIELDS = ["label", "symbol", "energy", "duration"] as const;
export type OverridableField = (typeof OVERRIDABLE_FIELDS)[number];

export type HistorySnapshot = {
  label?: string | null;
  symbol?: string | null;
  energy_step_v2?: string | null;
  afterglow_tendency?: string | null;
  concept_version?: number | null;
  captured_at?: string | null;
};

export type DisplayItemInput = {
  label?: string | null;
  symbol?: string | null;
  energy_step_v2?: string | null;
  completed_at?: string | null;
  child_vetoed_at?: string | null;
  metadata?: Record<string, unknown> | null;
};

export type DisplayConceptInput = {
  label?: string | null;
  energy_step_v2?: string | null;
  version?: number | null;
} | null;

export type ItemDisplay = {
  label: string;
  symbol: string | null;
  /** Item-level energy step that must be honoured; null = follow the concept. */
  energyStepOverride: string | null;
  source: "history" | "override" | "concept" | "copy";
  /** Concept version the row reflects (history: version at capture time). */
  version: number | null;
  /** True when history captured an older version than the concept has now. */
  isOlderVersion: boolean;
};

export function readOverrideFields(metadata: Record<string, unknown> | null | undefined): Set<OverridableField> {
  const raw = metadata?.override_fields;
  const out = new Set<OverridableField>();
  if (!Array.isArray(raw)) return out;
  for (const v of raw) {
    if ((OVERRIDABLE_FIELDS as readonly string[]).includes(v as string)) out.add(v as OverridableField);
  }
  return out;
}

export function readHistorySnapshot(metadata: Record<string, unknown> | null | undefined): HistorySnapshot | null {
  const raw = metadata?.history_snapshot;
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as HistorySnapshot) : null;
}

/** Adds fields to the override set (metadata patch, PATCH semantics). */
export function withOverrideFields(
  metadata: Record<string, unknown> | null | undefined,
  fields: OverridableField[],
): Record<string, unknown> {
  const set = readOverrideFields(metadata);
  for (const f of fields) set.add(f);
  return { ...(metadata ?? {}), override_fields: Array.from(set).sort() };
}

const clean = (v: string | null | undefined) => (typeof v === "string" && v.trim() ? v.trim() : null);

export function resolveItemDisplay(item: DisplayItemInput, concept: DisplayConceptInput): ItemDisplay {
  const closed = Boolean(item.completed_at || item.child_vetoed_at);
  const currentVersion = concept?.version ?? null;

  if (closed) {
    const snap = readHistorySnapshot(item.metadata);
    if (snap) {
      const v = snap.concept_version ?? null;
      // The row's own day name (routine container, "Sara Kleinschild") wins:
      // the activity's label must never rename finished history.
      return {
        label: clean(item.label) ?? clean(snap.label) ?? "Aktivität",
        symbol: snap.symbol ?? item.symbol ?? null,
        energyStepOverride: snap.energy_step_v2 ?? item.energy_step_v2 ?? null,
        source: "history",
        version: v,
        isOlderVersion: v != null && currentVersion != null && v < currentVersion,
      };
    }
    // Legacy history without snapshot: the stored copy already IS "then".
    return {
      label: clean(item.label) ?? clean(concept?.label) ?? "Aktivität",
      symbol: item.symbol ?? null,
      energyStepOverride: item.energy_step_v2 ?? null,
      source: "copy",
      version: null,
      isOlderVersion: false,
    };
  }

  const overrides = readOverrideFields(item.metadata);
  const conceptLabel = clean(concept?.label);
  const labelOverride = overrides.has("label") ? clean(item.label) : null;
  const label = labelOverride ?? conceptLabel ?? clean(item.label) ?? "Aktivität";
  // Item energy is only ever written by an explicit parent edit, so its
  // presence is itself the deliberate override (item override > concept).
  const energyStepOverride = item.energy_step_v2 ?? null;
  return {
    label,
    symbol: item.symbol ?? null,
    energyStepOverride,
    source: labelOverride ? "override" : conceptLabel ? "concept" : "copy",
    version: currentVersion,
    isOlderVersion: false,
  };
}
