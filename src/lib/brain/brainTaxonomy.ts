export const BRAIN_COLUMN_ORDER = ["executive", "interaction", "memory", "infra"] as const;

export type BrainColumnKey = (typeof BRAIN_COLUMN_ORDER)[number];

export function brainRegionToColumn(region: string | null): BrainColumnKey {
  if (!region) return "infra";
  if (/frontal|hypothalamus|executive/i.test(region)) return "executive";
  if (/thalamus/i.test(region)) return "interaction";
  if (/working memory|memory/i.test(region)) return "memory";
  return "infra";
}

export const SCIENCE_TOPIC_ORDER = ["body", "brain", "focus", "connection", "practice"] as const;
export type ScienceTopicKey = (typeof SCIENCE_TOPIC_ORDER)[number];

export function normalizeScienceTopics(values: readonly (string | null)[]): ScienceTopicKey[] {
  const present = new Set(values.filter((value): value is string => Boolean(value)));
  return SCIENCE_TOPIC_ORDER.filter((topic) => present.has(topic));
}

export function normalizeBrainColumns(regions: readonly (string | null)[]): BrainColumnKey[] {
  const present = new Set(regions.map(brainRegionToColumn));
  return BRAIN_COLUMN_ORDER.filter((column) => present.has(column));
}