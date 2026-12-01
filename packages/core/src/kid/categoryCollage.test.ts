import { describe, expect, it } from "vitest";

import {
  CATEGORY_COLLAGE_MAX,
  buildCategoryCover,
  normalizeCoverMode,
} from "./categoryCollage";

const urls = (n: number) => Array.from({ length: n }, (_, i) => `img-${i}`);

describe("normalizeCoverMode", () => {
  it("defaults to the collage standard", () => {
    expect(normalizeCoverMode(undefined)).toBe("collage");
    expect(normalizeCoverMode(null)).toBe("collage");
    expect(normalizeCoverMode("nonsense")).toBe("collage");
    expect(normalizeCoverMode("image")).toBe("image");
  });
});

describe("buildCategoryCover", () => {
  it("caps the collage at four pictures", () => {
    expect(buildCategoryCover(urls(9))).toEqual({
      kind: "collage",
      urls: ["img-0", "img-1", "img-2", "img-3"],
    });
    expect(CATEGORY_COLLAGE_MAX).toBe(4);
  });

  it("uses fewer pictures when fewer exist", () => {
    expect(buildCategoryCover(urls(3)).urls).toHaveLength(3);
    expect(buildCategoryCover(urls(2)).kind).toBe("collage");
  });

  it("paints a lone picture full bleed instead of a tiny framed thumbnail", () => {
    expect(buildCategoryCover(["only"])).toEqual({ kind: "single", urls: ["only"] });
  });

  it("lets an explicit picture win over the collage", () => {
    expect(buildCategoryCover(urls(4), { mode: "image", coverUrl: "own.webp" })).toEqual({
      kind: "single",
      urls: ["own.webp"],
    });
  });

  it("falls back to the collage when the chosen picture is gone", () => {
    expect(buildCategoryCover(urls(2), { mode: "image", coverUrl: null }).kind).toBe("collage");
  });

  it("falls back to the explicit picture when the category has no images", () => {
    expect(buildCategoryCover([], { mode: "collage", coverUrl: "own.webp" })).toEqual({
      kind: "single",
      urls: ["own.webp"],
    });
  });

  it("returns nothing to paint when there is nothing at all", () => {
    expect(buildCategoryCover([null, undefined, ""])).toEqual({ kind: "collage", urls: [] });
  });

  it("never repeats the same picture inside one collage", () => {
    expect(buildCategoryCover(["a", "a", "b"]).urls).toEqual(["a", "b"]);
  });
});
