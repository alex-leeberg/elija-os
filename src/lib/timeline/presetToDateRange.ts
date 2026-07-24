/**
 * Pure helper to turn a TimeRange preset (1w / 1m / 1q / 1y / 3y / all) into
 * an ISO YYYY-MM-DD date window for server queries.
 *
 * Used by the Timeline route to wire the shared TimeRangePresetBar into
 * `lifeTimeline.server.ts`'s `fromDate` parameter. The Somatogram has its
 * own age-months domain so it does not use this helper directly.
 *
 * Berlin-time semantics: always slice the ISO calendar day in UTC; the
 * caller passes a Berlin "now" so day boundaries match user expectation.
 *
 * For `"all"`, when `dob` is provided we use `dob`; otherwise we fall back
 * to a hard floor (100 years before now) so the server query stays bounded.
 */
import type { SomatogramPresetKey } from "@/lib/medical/kiggs/presetZoom";

const MS_PER_DAY = 86_400_000;

const PRESET_DAYS: Record<Exclude<SomatogramPresetKey, "all">, number> = {
  "1w": 7,
  "1m": 30,
  "1q": 90,
  "1y": 365,
  "3y": 3 * 365,
};

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export type DateWindow = {
  fromIso: string;
  toIso: string;
};

export function presetToDateRange(
  preset: SomatogramPresetKey,
  now: Date,
  dob?: Date | null,
): DateWindow {
  const toIso = isoDay(now);
  if (preset === "all") {
    const floor =
      dob && Number.isFinite(dob.getTime())
        ? dob
        : new Date(now.getTime() - 100 * 365 * MS_PER_DAY);
    return { fromIso: isoDay(floor), toIso };
  }
  const days = PRESET_DAYS[preset];
  const from = new Date(now.getTime() - days * MS_PER_DAY);
  return { fromIso: isoDay(from), toIso };
}
