/**
 * Shipped stand-in for the public feature list. Used only when the database
 * cannot answer, so visitors still read every main feature instead of an
 * error page. Main features only — never updates or founder tooling.
 */
import { FEATURE_CATALOG, FEATURE_HUB_ORDER, catalogTier } from "./featureCatalog";

export type FallbackFeature = {
  kind: "feature";
  featureSlug: string;
  hubSlug: string;
  headline: string;
  subheadline: string;
  bodyMd: string;
  icon: string;
  color: string;
  imageUrl: null;
  imagePublicUrl: null;
  seoTitle: null;
  seoDescription: null;
  seoContentHash: null;
  studySlugs: string[];
  linkedStudies: never[];
  topRank: number | null;
};

export function fallbackFeatureSections(locale: "de" | "en"): Array<{ hubSlug: string; features: FallbackFeature[]; media: never[] }> {
  const order: readonly string[] = FEATURE_HUB_ORDER;
  const byHub = new Map<string, FallbackFeature[]>();
  for (const entry of FEATURE_CATALOG) {
    if (catalogTier(entry) !== "major") continue;
    const copy = entry[locale];
    const list = byHub.get(entry.hubSlug) ?? [];
    list.push({
      kind: "feature",
      featureSlug: entry.slug,
      hubSlug: entry.hubSlug,
      headline: copy.headline,
      subheadline: copy.subheadline,
      bodyMd: copy.body,
      icon: entry.icon,
      color: entry.color,
      imageUrl: null,
      imagePublicUrl: null,
      seoTitle: null,
      seoDescription: null,
      seoContentHash: null,
      studySlugs: [],
      linkedStudies: [],
      topRank: entry.topRank ?? null,
    });
    byHub.set(entry.hubSlug, list);
  }
  return [...byHub.entries()]
    .sort(([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
    .map(([hubSlug, features]) => ({ hubSlug, features, media: [] }));
}
