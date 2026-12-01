import type { FeatureTier } from "./featureTier";
/**
 * featureItems — pure logic for the marketing feature catalog.
 *
 * A "feature" is one benefit-shaped capability of Elija OS: a name, a one-line
 * promise, two to three sentences of body copy, an icon, a colour world, and
 * optionally a photo plus linked studies. The same row feeds the founder
 * drawers' media rail and the public `/features` page, so validation,
 * ordering and grouping live here — once — instead of in either surface.
 */

/** Colour worlds. Six on purpose: enough to group, few enough to stay calm. */
export const FEATURE_COLORS = [
  "communication",
  "structure",
  "energy",
  "knowledge",
  "calm",
  "family",
] as const;
export type FeatureColorKey = (typeof FEATURE_COLORS)[number];

/**
 * Icon allowlist. Keys, not component names, so the DB never carries an
 * arbitrary string into the renderer.
 */
export const FEATURE_ICONS = [
  "talk",
  "voice",
  "plan",
  "clock",
  "energy",
  "brain",
  "picture",
  "camera",
  "food",
  "history",
  "notebook",
  "timeline",
  "document",
  "heart",
  "shield",
  "family",
  "settings",
  "sparkle",
  "flask",
  "bell",
  "moon",
  "check",
] as const;
export type FeatureIconKey = (typeof FEATURE_ICONS)[number];

export const MAX_FEATURE_HEADLINE = 60;
export const MAX_FEATURE_SUBHEADLINE = 160;
export const MAX_FEATURE_BODY = 900;
export const MAX_FEATURE_STUDIES = 4;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type FeatureLocale = "de" | "en";

/** One feature exactly as it is rendered — after server resolution. */
export type FeatureEntry = {
  slug: string;
  locale: FeatureLocale;
  hubSlug: string;
  headline: string;
  subheadline: string;
  bodyMd: string;
  icon: FeatureIconKey;
  color: FeatureColorKey;
  /** Raw storage path (editor round-trip); may be null. */
  imagePath: string | null;
  /** Signed URL for in-app display. */
  imageUrl: string | null;
  /** Stable passthrough URL — crawlers and long-lived markup. */
  imagePublicUrl: string | null;
  /** Optional editorial search/share overrides. Null means automatic. */
  seoTitle: string | null;
  seoDescription: string | null;
  seoContentHash: string | null;
  studySlugs: string[];
  sortOrder: number;
  /** 1..3 marks a hero feature on `/features`; null = ordinary. */
  topRank: number | null;
  /**
   * ISO timestamp when the founder archived the card, `null` while it is live.
   * Archived cards stay in the founder list (with an "archived" badge) so a
   * retired feature can be brought back instead of being lost.
   */
  archivedAt?: string | null;
  /** Publication state of the card; only "published" reaches visitors. */
  status?: "draft" | "published";
  /** major = public lists, update = changelog only, internal = never public. */
  tier?: FeatureTier;
  /** Changelog release of an `update` card. */
  releaseVersion?: string | null;
};

/**
 * Split a founder list into what visitors see and what sits in the archive.
 * Pure so both the list and its tests agree on one definition of "archived".
 */
export function splitFeatureArchive<T extends { archivedAt?: string | null }>(
  rows: readonly T[],
): { active: T[]; archived: T[] } {
  const active: T[] = [];
  const archived: T[] = [];
  for (const row of rows) {
    if (row.archivedAt) archived.push(row);
    else active.push(row);
  }
  return { active, archived };
}

export function isFeatureColor(value: unknown): value is FeatureColorKey {
  return typeof value === "string" && (FEATURE_COLORS as readonly string[]).includes(value);
}

export function isFeatureIcon(value: unknown): value is FeatureIconKey {
  return typeof value === "string" && (FEATURE_ICONS as readonly string[]).includes(value);
}

export function isFeatureSlug(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 96 && SLUG_PATTERN.test(value);
}

/** Fall back rather than throw: one bad value must never blank a page. */
export function coerceFeatureColor(value: unknown): FeatureColorKey {
  return isFeatureColor(value) ? value : "structure";
}

export function coerceFeatureIcon(value: unknown): FeatureIconKey {
  return isFeatureIcon(value) ? value : "sparkle";
}

/** Trim, cap, and collapse whitespace for a single-line field. */
export function cleanFeatureLine(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function cleanFeatureBody(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").trim().slice(0, MAX_FEATURE_BODY);
}

/** Drop invalid / duplicate study references, cap the list. */
export function normalizeFeatureStudies(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const slug = entry.trim().toLowerCase();
    if (!isFeatureSlug(slug) || out.includes(slug)) continue;
    out.push(slug);
    if (out.length >= MAX_FEATURE_STUDIES) break;
  }
  return out;
}

/** Rail and page order: explicit sortOrder first, then a stable name tiebreak. */
export function sortFeatures<T extends { sortOrder: number; headline: string }>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.headline.localeCompare(b.headline),
  );
}

/**
 * The three hero features for `/features`. `topRank` wins when set; otherwise
 * the earliest-sorted features fill the remaining slots, so the page never
 * looks broken just because nobody ranked anything yet.
 */
export function pickTopFeatures<T extends { topRank: number | null; sortOrder: number; headline: string }>(
  rows: readonly T[],
  limit = 3,
): T[] {
  const ranked = rows
    .filter((row) => typeof row.topRank === "number" && row.topRank > 0)
    .sort((a, b) => (a.topRank ?? 0) - (b.topRank ?? 0));
  const rest = sortFeatures(rows.filter((row) => !ranked.includes(row)));
  return [...ranked, ...rest].slice(0, Math.max(0, limit));
}

/** Group for the `/features` page: one section per hub area, order preserved. */
export function groupFeaturesByHub<T extends { hubSlug: string; sortOrder: number; headline: string }>(
  rows: readonly T[],
  hubOrder: readonly string[],
): Array<{ hubSlug: string; features: T[] }> {
  const buckets = new Map<string, T[]>();
  for (const row of rows) {
    const list = buckets.get(row.hubSlug);
    if (list) list.push(row);
    else buckets.set(row.hubSlug, [row]);
  }
  const ordered: Array<{ hubSlug: string; features: T[] }> = [];
  for (const hub of hubOrder) {
    const list = buckets.get(hub);
    if (list && list.length > 0) {
      ordered.push({ hubSlug: hub, features: sortFeatures(list) });
      buckets.delete(hub);
    }
  }
  for (const [hubSlug, list] of buckets) {
    ordered.push({ hubSlug, features: sortFeatures(list) });
  }
  return ordered;
}

/** Move one feature by delta inside its own list (founder reorder arrows). */
export function moveFeature<T>(items: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length) return items;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved as T);
  return next;
}

/** Re-index a reordered list to dense 0..n sortOrder values for persistence. */
export function denseFeatureOrder<T extends { slug: string }>(
  items: readonly T[],
): Array<{ slug: string; sortOrder: number }> {
  return items.map((item, index) => ({ slug: item.slug, sortOrder: index * 10 }));
}

/**
 * First paragraph, markdown noise stripped — the rail tile and the page teaser
 * both need one readable line without rendering markdown.
 */
export function featureTeaser(bodyMd: string, maxChars = 180): string {
  const flat = (bodyMd.split(/\n{2,}/)[0] ?? "")
    .replace(/^\s*(?:[-+*]|\d+\.)\s+/gm, "")
    .replace(/[*_`>#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (flat.length <= maxChars) return flat;
  return `${flat.slice(0, maxChars - 1).trimEnd()}…`;
}
