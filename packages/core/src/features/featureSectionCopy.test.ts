import { describe, expect, it } from "vitest";

import {
  featureSectionSlotKey,
  findCopyBlock,
  resolveCopyHeadline,
  resolveCopyIntro,
  resolveSlotCopy,
} from "./featureSectionCopy";

describe("featureSectionCopy", () => {
  it("prefers CMS copy and falls back to the shipped text", () => {
    expect(resolveCopyHeadline({ heroHeadline: "Alles, was Elija OS kann" }, "Features")).toBe(
      "Alles, was Elija OS kann",
    );
    expect(resolveCopyHeadline({ heroHeadline: "   " }, "Features")).toBe("Features");
    expect(resolveCopyHeadline(null, "Features")).toBe("Features");
  });

  it("treats an empty intro as nothing to render", () => {
    expect(resolveCopyIntro({ heroSubheadline: "Ein Tag, planbar." })).toBe("Ein Tag, planbar.");
    expect(resolveCopyIntro({ heroSubheadline: "" }, "Fallback")).toBe("Fallback");
    expect(resolveCopyIntro(null)).toBeNull();
  });

  it("ignores inactive and mismatched blocks", () => {
    const blocks = [
      { slotKey: "outro", label: "Alt", contentMd: "x", isActive: false },
      { slotKey: "outro", label: "Neu", contentMd: "Body", isActive: true },
    ];
    expect(findCopyBlock(blocks, "outro")?.label).toBe("Neu");
    expect(findCopyBlock(blocks, "top")).toBeNull();
    expect(resolveSlotCopy(blocks, "outro", "Demo")).toEqual({ title: "Neu", body: "Body" });
    expect(resolveSlotCopy([], "outro", "Demo")).toEqual({ title: "Demo", body: null });
  });

  it("names one stable slot per hub section", () => {
    expect(featureSectionSlotKey("hub-kid")).toBe("section.hub-kid");
  });
});
