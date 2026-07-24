/**
 * Exclusive filter chips for the timeline rows.
 *
 * When a tag/condition filter is active, each visible row swaps its
 * generic dominantTags + value pill for an exclusive chip list keyed
 * off the active filter ids. Numeric chips display either:
 *   - one chip per raw sample (in time order) when `metricSamples[id]`
 *     has entries — supports multi-entry days like `[W] 15.1 kg`,
 *     `[W] 15.4 kg`; or
 *   - a single chip with the day average as a fallback.
 */

export type MetricSample = {
  id: string;
  observedAt: string;
  valueNumeric: number;
  unit: string | null;
  /** Phase 2 — raw provenance from `health_observations.source`. */
  source?: string | null;
  /** Phase 2 — extracted clinic / issuer name (`origin_label`). */
  originLabel?: string | null;
};

export type RowChipDef = {
  /** Tag id this chip represents. */
  id: string;
  /** Stable per-chip key (id + sample suffix for multi-entry days). */
  key: string;
  /** Human label. */
  label: string;
  /** Chip flavour — drives whether the icon/value renders. */
  kind: "boolean" | "numeric" | "concept";
  /** Pre-formatted value text (e.g. "15.2 kg") when numeric, else null. */
  valueText: string | null;
  /** Phase 2 — provenance payload (only set for numeric chips backed by a sample). */
  source?: string | null;
  originLabel?: string | null;
};

export type FilterRowSource = {
  dominantTags: readonly string[];
  moodAvg: number | null;
  sleepAvg: number | null;
  metricAverages: Record<string, number>;
  metricSamples?: Record<string, MetricSample[]>;
};

export type RowChipTagDef = {
  label: string;
  kind: "boolean" | "numeric" | "concept";
  unit?: string | null;
  step?: number;
};

function digitsFor(id: string, step: number | undefined): number {
  if (step !== undefined && step < 1) return 1;
  if (id === "weight") return 1;
  if (id === "sleep" || id === "mood") return 1;
  return 0;
}

export function numericValueFor(
  id: string,
  row: FilterRowSource,
): number | null {
  if (id === "mood") return row.moodAvg;
  if (id === "sleep") return row.sleepAvg;
  const v = row.metricAverages[id];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function formatNumeric(
  id: string,
  v: number,
  unit: string | null | undefined,
  step: number | undefined,
): string {
  const digits = digitsFor(id, step);
  return `${v.toFixed(digits)}${unit ? ` ${unit}` : ""}`;
}

export function buildRowChips(
  activeFilterIds: readonly string[],
  row: FilterRowSource,
  tagDefs: ReadonlyMap<string, RowChipTagDef>,
): RowChipDef[] {
  const out: RowChipDef[] = [];
  const seen = new Set<string>();
  for (const id of activeFilterIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const def = tagDefs.get(id);
    const label = def?.label ?? id;
    const kind = def?.kind ?? "concept";
    if (kind === "numeric") {
      const samples = row.metricSamples?.[id];
      if (samples && samples.length > 0) {
        const sorted = [...samples].sort((a, b) =>
          a.observedAt < b.observedAt ? -1 : 1,
        );
        for (const s of sorted) {
          const unit = s.unit ?? def?.unit ?? "";
          out.push({
            id,
            key: `${id}:${s.id}`,
            label,
            kind,
            valueText: formatNumeric(id, s.valueNumeric, unit, def?.step),
            source: s.source ?? null,
            originLabel: s.originLabel ?? null,
          });
        }
        continue;
      }
      const v = numericValueFor(id, row);
      if (v === null) {
        out.push({ id, key: id, label, kind, valueText: null });
        continue;
      }
      out.push({
        id,
        key: id,
        label,
        kind,
        valueText: formatNumeric(id, v, def?.unit ?? null, def?.step),
      });
    } else {
      out.push({ id, key: id, label, kind, valueText: null });
    }
  }
  return out;
}
