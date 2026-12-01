/**
 * categoryCollage — what picture does a CATEGORY tile show?
 *
 * A single photo of one activity is misleading: the child taps "Freizeit" and
 * expects the thing on the tile. So the default is a calm collage of up to four
 * pictures that actually live inside that category — the same ones the child
 * finds one level deeper.
 *
 * Four, not six or eight: the tile is ~160 px wide on a phone, so eight images
 * would be ~45 px each and unreadable. Four stay recognisable.
 *
 * A parent (or the shared standard) may override the collage with exactly one
 * picture — either an activity image or an uploaded one. That always wins.
 *
 * Pure + DB-free; the kid drawer and the parent preview share it.
 */

export const CATEGORY_COLLAGE_MAX = 4;

export type CategoryCoverMode = "collage" | "image";

export type CategoryCover = {
  /** `single` ⇒ paint one full-bleed picture; `collage` ⇒ paint the grid. */
  kind: "single" | "collage";
  /** 0…4 urls, deduplicated, in order. */
  urls: string[];
};

export function normalizeCoverMode(value: unknown): CategoryCoverMode {
  return value === "image" ? "image" : "collage";
}

/**
 * Resolve the cover for one category.
 *
 * Precedence:
 *   1. mode `image` + an explicit picture  → that picture, full bleed
 *   2. collage of up to `max` activity pictures
 *   3. nothing (caller falls back to a glyph)
 *
 * A collage of exactly one picture is returned as `single`: a lone framed
 * thumbnail inside a big tile looks broken, not premium.
 */
export function buildCategoryCover(
  activityImageUrls: readonly (string | null | undefined)[],
  options: {
    mode?: CategoryCoverMode | null;
    /** Explicit single picture (activity image or uploaded file). */
    coverUrl?: string | null;
    max?: number;
  } = {},
): CategoryCover {
  const mode = normalizeCoverMode(options.mode ?? "collage");
  const cover = typeof options.coverUrl === "string" && options.coverUrl.trim() ? options.coverUrl : null;
  if (mode === "image" && cover) return { kind: "single", urls: [cover] };

  const max = Math.max(1, options.max ?? CATEGORY_COLLAGE_MAX);
  const urls: string[] = [];
  for (const raw of activityImageUrls) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    if (urls.includes(raw)) continue;
    urls.push(raw);
    if (urls.length >= max) break;
  }

  if (urls.length === 0) return cover ? { kind: "single", urls: [cover] } : { kind: "collage", urls: [] };
  if (urls.length === 1) return { kind: "single", urls };
  return { kind: "collage", urls };
}
