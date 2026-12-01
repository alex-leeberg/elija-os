/**
 * Child-side wish categories after the parent's talker hide/order prefs.
 *
 * The category tile's collage must show only what the child will actually
 * find inside the category — a hidden activity never appears on the cover,
 * the next visible one moves up, and a category with nothing visible is
 * dropped. Pro (parent) mode keeps everything so it can be shown again.
 */
import { buildCategoryCover, normalizeCoverMode } from "./categoryCollage";
import type { ChildChoiceCategory } from "./childChoice";
import { orderForMode, wishSlotKey, type TalkPrefMap } from "../talk/talkProEdit";

export function applyWishPrefsToCategories(
  categories: readonly ChildChoiceCategory[],
  prefs: TalkPrefMap,
  options: {
    proMode: boolean;
    coverByTag?: Record<string, string | null>;
    coverModeByTag?: Record<string, string | null>;
  },
): ChildChoiceCategory[] {
  if (options.proMode) return [...categories];
  const out: ChildChoiceCategory[] = [];
  for (const category of categories) {
    const activities = orderForMode(category.activities, prefs, (a) => wishSlotKey(a.id), false);
    if (activities.length === 0) continue;
    const cover = buildCategoryCover(
      activities.map((a) => a.imageUrl ?? null),
      {
        mode: normalizeCoverMode(options.coverModeByTag?.[category.tag]),
        coverUrl: options.coverByTag?.[category.tag] ?? null,
      },
    );
    out.push({ ...category, activities, cover, coverImageUrl: cover.urls[0] ?? null });
  }
  return out;
}
