/**
 * featureArticle — pure assembly rules for the public features article.
 *
 * The article is a summary of everything the founder already curated: the
 * letter's media, every hub page's media and the feature catalog. Two rules
 * decide what the reader sees, and both are pure so they can be tested without
 * a database:
 *
 *  - the same image or study must appear exactly once, no matter how many hub
 *    pages reference it (first occurrence wins, so the letter keeps its lead
 *    image);
 *  - a hub section only exists when it has something to show.
 */

export type ArticleMediaKey = { kind: "image"; path: string } | { kind: "study"; studySlug: string };

/** First occurrence wins; later duplicates of the same image/study are dropped. */
export function dedupeArticleMedia<T extends ArticleMediaKey>(entries: T[]): T[] {
  const seenImages = new Set<string>();
  const seenStudies = new Set<string>();
  const out: T[] = [];
  for (const entry of entries) {
    if (entry.kind === "image") {
      if (seenImages.has(entry.path)) continue;
      seenImages.add(entry.path);
    } else {
      if (seenStudies.has(entry.studySlug)) continue;
      seenStudies.add(entry.studySlug);
    }
    out.push(entry);
  }
  return out;
}

/**
 * Group features and media into hub sections in catalog order, dropping empty
 * ones. Keeps the article's spine identical to the founder drawers' order.
 */
export function buildArticleSections<F extends { hubSlug: string }, M>(
  hubOrder: readonly string[],
  features: F[],
  mediaByHub: Map<string, M[]>,
): Array<{ hubSlug: string; features: F[]; media: M[] }> {
  return hubOrder
    .map((hubSlug) => ({
      hubSlug,
      features: features.filter((feature) => feature.hubSlug === hubSlug),
      media: mediaByHub.get(hubSlug) ?? [],
    }))
    .filter((section) => section.features.length > 0 || section.media.length > 0);
}

/**
 * Locale pick for rows authored German-first: exact locale, else the German
 * row. A missing translation must never blank a tile.
 */
export function pickLocaleRow<T extends { locale: string }>(rows: T[], locale: string): T | null {
  return rows.find((row) => row.locale === locale) ?? rows.find((row) => row.locale === "de") ?? null;
}
