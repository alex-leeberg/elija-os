export const DAY_SEGMENTS = ["morning", "late_morning", "noon", "afternoon", "evening"] as const;

export type DaySegment = (typeof DAY_SEGMENTS)[number];

export const DAY_SEGMENT_LABELS: Record<DaySegment, string> = {
  morning: "Morning",
  late_morning: "Late morning",
  noon: "Noon",
  afternoon: "Afternoon",
  evening: "Evening",
};

const DAY_SEGMENT_SET = new Set<string>(DAY_SEGMENTS);

export function normalizeDaySegment(value: string | null | undefined): DaySegment {
  return DAY_SEGMENT_SET.has(value ?? "") ? (value as DaySegment) : "morning";
}

export function daySegmentIndex(value: string | null | undefined) {
  return DAY_SEGMENTS.indexOf(normalizeDaySegment(value));
}

export function isTimeAnchor(value: string | null | undefined) {
  return /^\d{2}:\d{2}$/.test(value ?? "");
}

export function normalizeTimeAnchor(value: string | null | undefined) {
  if (!value) return undefined;
  const compact = value.slice(0, 5);
  return isTimeAnchor(compact) ? compact : undefined;
}
