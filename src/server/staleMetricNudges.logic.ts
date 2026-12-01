import { childNamePossessive } from "@elija-os/core/tenant/childName";

/**
 * Pure helpers for Pillar 3 — Agentic Rules & Blind Triggers.
 *
 * Kept free of DB/Supabase imports so they can be unit-tested with Vitest.
 */

export type DailyPulseLogbook = {
  sleep_rating: number | null;
  mood_rating: number | null;
} | null;

/**
 * Daily-pulse idempotency rule: if BOTH sleep & mood are already recorded
 * for today, the cron must NOT post the daily-pulse question again.
 */
export function shouldSuppressDailyPulse(entry: DailyPulseLogbook): boolean {
  if (!entry) return false;
  return entry.sleep_rating !== null && entry.mood_rating !== null;
}

/**
 * Returns true when the latest observation is at least `cadenceDays` old.
 * If there is no prior observation we treat it as stale (n=Infinity).
 */
export function isMetricStale(input: {
  lastObservedAt: string | null;
  now: Date;
  cadenceDays: number;
}): { stale: boolean; daysSince: number } {
  if (!input.lastObservedAt) return { stale: true, daysSince: Number.POSITIVE_INFINITY };
  const last = new Date(input.lastObservedAt).getTime();
  if (!Number.isFinite(last)) return { stale: true, daysSince: Number.POSITIVE_INFINITY };
  const deltaMs = input.now.getTime() - last;
  const daysSince = Math.floor(deltaMs / (24 * 60 * 60 * 1000));
  return { stale: daysSince >= input.cadenceDays, daysSince };
}

/**
 * "Erinnerung: <Kindname>s Gewicht zuletzt am 21.05.2026 = 19.75 kg
 *  (4 Tage her). Magst du jetzt eintragen?"
 *
 * Falls back gracefully when no prior measurement exists.
 */
export function buildStaleNudgeBody(input: {
  metricLabelDe: string;
  lastDateIso: string | null;
  lastValue: number | null;
  unit: string | null;
  daysSince: number;
  /** Tenant's child name; the German genitive is derived from it. */
  childName?: string | null;
}): string {
  const label = input.metricLabelDe;
  const childPossessive = childNamePossessive(input.childName, "de");
  if (input.lastDateIso === null || input.lastValue === null) {
    return `Erinnerung: Noch kein ${label} eingetragen. Magst du jetzt einen Wert eintragen?`;
  }
  const dateDe = formatBerlinDateDe(input.lastDateIso);
  const value = formatNumberDe(input.lastValue);
  const unit = input.unit ? ` ${input.unit}` : "";
  const days = Number.isFinite(input.daysSince) ? input.daysSince : 0;
  return `Erinnerung: ${childPossessive} ${label} zuletzt am ${dateDe} = ${value}${unit} (${days} Tage her). Magst du jetzt eintragen?`;
}

export function buildNudgeTitle(metricLabelDe: string): string {
  return `${metricLabelDe} eintragen`;
}

/**
 * dd.mm.yyyy in Europe/Berlin from an ISO datetime or date.
 */
export function formatBerlinDateDe(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const fmt = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return fmt.format(d);
}

function formatNumberDe(n: number): string {
  // Up to 2 decimals, German comma. Strip trailing zeros.
  const fixed = Math.round(n * 100) / 100;
  return fixed.toString().replace(".", ",");
}

/**
 * Stable idempotency key for one nudge per metric per day per family.
 * Used in metadata so the cron can detect duplicates cheaply.
 */
export function buildNudgeIdempotencyKey(input: {
  familyId: string;
  metricKey: string;
  dateIso: string;
}): string {
  return `metric_nudge:${input.metricKey}:${input.dateIso}:${input.familyId}`;
}

export const NUDGE_METADATA_KIND_PREFIX = "metric_nudge_";
