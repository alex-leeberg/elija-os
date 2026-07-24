/**
 * Single source of truth for tooltip / drawer age formatting on the Somatogram.
 *
 * Rules (PO mandate):
 *  - Age < 1 year  → strictly months          → e.g. "8 mo (15.06.2026)"
 *  - Age >= 1 year → years with 1 decimal     → e.g. "7.7 y (15.06.2026)"
 *  - Date is always rendered DD.MM.YYYY in brackets.
 *
 * Pure function — fully unit-tested.
 */

export type AgeWithDate = {
  age: string;
  date: string;
  /** Convenience: `"8 mo (15.06.2026)"` ready to paste into a tooltip. */
  combined: string;
};

export function formatAgeWithDate(
  ageMonths: number,
  measuredAt: Date | string | number | null | undefined,
): AgeWithDate {
  const d = toDate(measuredAt);
  const date = d ? formatDDMMYYYY(d) : "—";
  const months = Math.max(0, ageMonths);
  const age = months < 12 ? `${Math.round(months)} mo` : `${(months / 12).toFixed(1)} y`;
  return { age, date, combined: `${age} (${date})` };
}

function toDate(v: Date | string | number | null | undefined): Date | null {
  if (v == null) return null;
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v : null;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d : null;
}

function formatDDMMYYYY(d: Date): string {
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

/** Derive a calendar date from a date-of-birth + age-in-months pivot. */
export function dateFromDobAndAgeMonths(
  dateOfBirth: string | Date | null | undefined,
  ageMonths: number,
): Date | null {
  if (!dateOfBirth) return null;
  const dob = dateOfBirth instanceof Date ? dateOfBirth : new Date(dateOfBirth);
  if (!Number.isFinite(dob.getTime())) return null;
  const d = new Date(dob.getTime());
  const fullMonths = Math.floor(ageMonths);
  const fractionalDays = Math.round((ageMonths - fullMonths) * 30.4375);
  d.setMonth(d.getMonth() + fullMonths);
  d.setDate(d.getDate() + fractionalDays);
  return d;
}
