import { describe, expect, it } from "vitest";
import { applyWishPrefsToCategories } from "./wishCategoryVisibility";
import { wishSlotKey } from "../talk/talkProEdit";
import type { ChildChoiceCategory } from "./childChoice";

const act = (id: string) => ({ id, label: id, tags: ["t"], imageUrl: `img-${id}` }) as never;
const cat = (tag: string, ids: string[]): ChildChoiceCategory =>
  ({ tag, label: null, activities: ids.map(act), coverImageUrl: null, cover: { kind: "collage", urls: [] }, score: 0 }) as never;

describe("applyWishPrefsToCategories", () => {
  it("hidden activity never appears in the collage; next visible moves up", () => {
    const prefs = { [wishSlotKey("a")]: { isHidden: true } } as never;
    const [c] = applyWishPrefsToCategories([cat("t", ["a", "b", "c", "d", "e"])], prefs, { proMode: false });
    expect(c!.cover.urls).toEqual(["img-b", "img-c", "img-d", "img-e"]);
    expect(c!.activities.map((x) => x.id)).toEqual(["b", "c", "d", "e"]);
  });
  it("collage follows the parent's sort order", () => {
    const prefs = { [wishSlotKey("c")]: { sortIndex: 0 }, [wishSlotKey("a")]: { sortIndex: 1 } } as never;
    const [c] = applyWishPrefsToCategories([cat("t", ["a", "b", "c"])], prefs, { proMode: false });
    expect(c!.cover.urls).toEqual(["img-c", "img-a", "img-b"]);
  });
  it("drops a category whose activities are all hidden", () => {
    const prefs = { [wishSlotKey("a")]: { isHidden: true } } as never;
    expect(applyWishPrefsToCategories([cat("t", ["a"])], prefs, { proMode: false })).toHaveLength(0);
  });
  it("pro mode keeps everything", () => {
    const prefs = { [wishSlotKey("a")]: { isHidden: true } } as never;
    expect(applyWishPrefsToCategories([cat("t", ["a"])], prefs, { proMode: true })[0]!.activities).toHaveLength(1);
  });
});
