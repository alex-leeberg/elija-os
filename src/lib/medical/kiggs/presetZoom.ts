/**
 * Pure helper for the Somatogram preset-zoom bar (1W / 1M / 1Q / 1Y / 3Y).
 *
 * Converts a wall-clock preset window ending at `now` into the chart's
 * age-in-months X-axis domain `[loMonths, hiMonths]`.
 *
 * Anti-anxiety padding: small presets (1W / 1M / 1Q) add 20% visual padding
 * to the left + right; large presets (1Y / 3Y) add 10%. The actual preset
 * boundaries are surfaced as `markers` so the chart can draw subtle dashed
 * reference lines inside the padded view. Clamps to `[0, +∞)` so we never
 * reach back before birth.
 *
 * Kept framework-free so it can be unit-tested without React/Recharts.
 */
export type SomatogramPresetKey = "1w" | "1m" | "1q" | "1y" | "3y" | "all";

/**
 * For "all" we use a sentinel: the window starts at birth (age 0) and ends at
 * `ageNow`. PRESET_DAYS is only used for finite windows; "all" is computed
 * specially in `presetToDomainWithMarkers`.
 */
const PRESET_DAYS: Record<Exclude<SomatogramPresetKey, "all">, number> = {
  "1w": 7,
  "1m": 30,
  "1q": 90,
  "1y": 365,
  "3y": 3 * 365,
};

const PRESET_PAD_RATIO: Record<SomatogramPresetKey, number> = {
  "1w": 0.2,
  "1m": 0.2,
  "1q": 0.2,
  "1y": 0.1,
  "3y": 0.1,
  "all": 0.05,
};

const MS_PER_DAY = 86_400_000;
const DAYS_PER_MONTH = 30.4375;

function monthsBetween(dob: Date, at: Date): number {
  return (at.getTime() - dob.getTime()) / MS_PER_DAY / DAYS_PER_MONTH;
}

export type PresetDomain = {
  /** Padded domain passed to the chart's XAxis. */
  domain: [number, number];
  /** Actual preset boundaries [start, end] — render as dashed ReferenceLines. */
  markers: [number, number];
};

/**
 * Compute the X-axis domain (in age-months) for a preset window ending at `now`,
 * including symmetric padding for visual context.
 * Returns `null` if `now` predates `dob` (no valid age).
 */
export function presetToDomainWithMarkers(
  dob: Date,
  preset: SomatogramPresetKey,
  now: Date,
): PresetDomain | null {
  const ageNow = monthsBetween(dob, now);
  if (!Number.isFinite(ageNow) || ageNow < 0) return null;
  const ageToRaw = ageNow;
  const ageFromRaw =
    preset === "all"
      ? 0
      : Math.max(
          0,
          monthsBetween(dob, new Date(now.getTime() - PRESET_DAYS[preset] * MS_PER_DAY)),
        );
  const rawSpan = Math.max(0.05, ageToRaw - ageFromRaw);
  const pad = rawSpan * PRESET_PAD_RATIO[preset];
  // "all" never pads the left edge below birth.
  const lo = preset === "all" ? 0 : Math.max(0, ageFromRaw - pad);
  const hi = ageToRaw + pad;
  return { domain: [lo, hi], markers: [ageFromRaw, ageToRaw] };
}

/**
 * Backwards-compatible wrapper returning only the padded `[lo, hi]` domain.
 * Existing callers (chart zoom apply, detection) keep working unchanged.
 */
export function presetToDomain(
  dob: Date,
  preset: SomatogramPresetKey,
  now: Date,
): [number, number] | null {
  const d = presetToDomainWithMarkers(dob, preset, now);
  return d ? d.domain : null;
}

/**
 * Match a current `[lo,hi]` domain against the preset list. Returns the preset
 * key whose computed (padded) domain matches within ±1 day, or null if the
 * user has manually panned/pinched away from any preset.
 */
export function detectActivePreset(
  dob: Date,
  domain: [number, number] | null,
  now: Date,
): SomatogramPresetKey | null {
  if (!domain) return null;
  const tolerance = 1 / DAYS_PER_MONTH; // 1 day in months
  for (const key of PRESET_KEYS) {
    const d = presetToDomain(dob, key, now);
    if (!d) continue;
    if (
      Math.abs(d[0] - domain[0]) <= tolerance &&
      Math.abs(d[1] - domain[1]) <= tolerance
    ) {
      return key;
    }
  }
  return null;
}

export const PRESET_KEYS: readonly SomatogramPresetKey[] = [
  "1w",
  "1m",
  "1q",
  "1y",
  "3y",
  "all",
];
