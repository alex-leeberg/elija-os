/**
 * Public activity catalogue (`/aktivitaeten`): one canonical page per activity
 * with all official themes on it (no per-theme pages → no thin duplicates).
 * Rollout is controlled HERE: only pages released by `indexRollout.ts` are indexable and in
 * the sitemap; every other activity page renders but is `noindex` until it is
 * deliberately released, so new activities never flood Google at once.
 */

import { berlinDate, releasedActivities } from "./indexRollout";
export const CATALOG_THEMES = ["Klar"] as const;
export type CatalogTheme = (typeof CATALOG_THEMES)[number];
export const THEME_SLUG: Record<CatalogTheme, string> = { Klar: "klar" };

export type CatalogArt = Partial<Record<string, string>>;
export interface CatalogStep { labelDe: string; labelEn: string; art: CatalogArt }
export interface CatalogActivity {
  key: string;
  labelDe: string;
  labelEn: string;
  category: string | null;
  startFeel: string | null;
  afterBattery: string | null;
  energyStep: string | null;
  minutes: number | null;
  art: CatalogArt;
  steps: CatalogStep[];
}

/** Hand-picked flagships shown on top of the hub before any search/filter. */
export const TOP_ACTIVITY_KEYS = [
  "brush-teeth", "anziehen", "wash-hands", "schaukeln", "spielplatz",
  "bett-schlafen-nacht", "schwimmbad", "baden", "fruhstuck", "trampolinhalle",
] as const;

/** Released for indexing today — grows automatically via the drip rollout (`indexRollout.ts`). */
export const indexedActivities = (date: string = berlinDate()) => releasedActivities(date);

/** Customer-facing category groups (DB categories are uneven; null = Alltag). */
export const CATALOG_CATEGORIES = [
  { id: "alltag", match: [null, "Bad", "Morgen & Abend", "Haushalt & Aufräumen", "Gesundheit & Termine"] },
  { id: "schule", match: ["Schule & Lernen", "Schule"] },
  { id: "spiel", match: ["Kreativ & Spiel", "Medien", "Spezialinteresse"] },
  { id: "bewegung", match: ["Sport & Bewegung"] },
  { id: "ruhe", match: ["Regulation", "Regulation & Safe Spaces"] },
  { id: "ausfluege", match: ["Ausflüge", "Ausflug", "Unterwegs & Erledigungen", "Tiere & Natur"] },
  { id: "soziales", match: ["Freunde & Soziales"] },
] as const;
export type CatalogCategoryId = (typeof CATALOG_CATEGORIES)[number]["id"];

export function categoryOf(a: Pick<CatalogActivity, "category">): CatalogCategoryId {
  for (const c of CATALOG_CATEGORIES) if ((c.match as readonly (string | null)[]).includes(a.category)) return c.id;
  return "alltag";
}

const UMLAUT: Record<string, string> = { "ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss" };
/** German, readable URL slug: "Zähne putzen" → "zaehne-putzen". */
export function activitySlug(labelDe: string): string {
  return labelDe.toLowerCase().replace(/[äöüß]/g, (m) => UMLAUT[m] ?? m)
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " und ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Slugs must be unique; a collision gets the concept key appended. */
export function withSlugs<T extends CatalogActivity>(list: T[]): (T & { slug: string })[] {
  const seen = new Map<string, number>();
  for (const a of list) { const s = activitySlug(a.labelDe); seen.set(s, (seen.get(s) ?? 0) + 1); }
  return list.map((a) => {
    const s = activitySlug(a.labelDe);
    return { ...a, slug: (seen.get(s) ?? 0) > 1 ? `${s}-${activitySlug(a.key)}` : s };
  });
}

export const isIndexedActivity = (key: string, date: string = berlinDate()) => indexedActivities(date).some(([k]) => k === key);

const norm = (s: string) => s.toLowerCase().replace(/[äöüß]/g, (m) => UMLAUT[m] ?? m).normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

/** Hub search + filter: matches DE/EN label and step labels, accent/umlaut-insensitive. */
export function filterCatalog<T extends CatalogActivity>(list: T[], query: string, category: CatalogCategoryId | "all"): T[] {
  const q = norm(query.trim());
  return list.filter((a) => {
    if (category !== "all" && categoryOf(a) !== category) return false;
    if (!q) return true;
    const hay = [a.labelDe, a.labelEn, ...a.steps.flatMap((s) => [s.labelDe, s.labelEn])].map(norm).join(" ");
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
}

/** Top shelf: curated order first, only activities that really have Klar art. */
export function topActivities<T extends CatalogActivity>(list: T[], max = 10): T[] {
  const byKey = new Map(list.map((a) => [a.key, a]));
  return TOP_ACTIVITY_KEYS.map((k) => byKey.get(k)).filter((a): a is T => !!a && !!a.art.Klar).slice(0, max);
}

/** Theme from `?theme=` slug, Klar as universal default. */
export function themeFromSlug(slug: string | undefined | null): CatalogTheme {
  return CATALOG_THEMES.find((t) => THEME_SLUG[t] === slug) ?? "Klar";
}
