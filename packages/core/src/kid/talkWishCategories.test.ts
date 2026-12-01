import { describe, expect, it } from "vitest";
import { buildChoiceCategories } from "./childChoice";

const c = (id: string, tags: string[]) => ({ id, label: id, tags, imageUrl: `https://x/${id}.png` }) as any;
const concepts = [c("a", ["auto", "draussen"]), c("b", ["auto"]), c("d", ["auto"]), c("e", ["auto"]), c("f", ["versteckt"])];
const wishOptions = { preselected: true, allTags: true, includeBlocked: true, maxActivities: Infinity, maxCategories: Infinity };

describe("talker wish categories", () => {
  it("shows hidden categories and multi-tag activities in every category", () => {
    const tags = buildChoiceCategories(concepts, [], wishOptions).map((x) => x.tag).sort();
    expect(tags).toEqual(["auto", "draussen", "versteckt"]);
  });
  it("paints a four-picture collage when no parent cover is passed", () => {
    const auto = buildChoiceCategories(concepts, [], wishOptions).find((x) => x.tag === "auto")!;
    expect(auto.cover.kind).toBe("collage");
    expect(auto.cover.urls).toHaveLength(4);
  });
  it("flow-style options still respect hidden categories", () => {
    const tags = buildChoiceCategories(concepts, [], { preselected: true, hiddenTags: ["versteckt"] }).map((x) => x.tag);
    expect(tags).not.toContain("versteckt");
  });
});
