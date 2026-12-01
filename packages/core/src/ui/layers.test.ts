import { describe, expect, it } from "vitest";
import { DRAWER_LAYERS, layerClass } from "./layers";

describe("drawer layers", () => {
  it("keeps the ladder strictly increasing", () => {
    const order = [
      DRAWER_LAYERS.activityEditor,
      DRAWER_LAYERS.stepEditor,
      DRAWER_LAYERS.imageWorkshop,
      DRAWER_LAYERS.uploadDeclaration,
      DRAWER_LAYERS.autoLogAsk,
    ];
    const flat = order.flatMap((l) => [l.overlay, l.content]);
    for (let i = 1; i < flat.length; i += 1) {
      const current = flat[i];
      const previous = flat[i - 1];
      if (current === undefined || previous === undefined) continue;
      expect(current).toBeGreaterThan(previous);
    }
  });

  it("keeps every Tailwind class static and addressable", () => {
    expect(layerClass("activityEditor", "overlay")).toBe("z-[49]");
    expect(layerClass("activityEditor", "content")).toBe("z-[50]");
    expect(layerClass("stepEditor", "overlay")).toBe("z-[121]");
    expect(layerClass("stepEditor", "content")).toBe("z-[122]");
    expect(layerClass("imageWorkshop", "overlay")).toBe("z-[135]");
    expect(layerClass("imageWorkshop", "content")).toBe("z-[136]");
    expect(layerClass("uploadDeclaration", "overlay")).toBe("z-[137]");
    expect(layerClass("uploadDeclaration", "content")).toBe("z-[138]");
    expect(layerClass("autoLogAsk", "overlay")).toBe("z-[210]");
    expect(layerClass("autoLogAsk", "content")).toBe("z-[211]");
  });

  it("opens the voice history above the Sprechen overlay", () => {
    // ParentTalkDrawer renders at z-[70].
    expect(DRAWER_LAYERS.talkHistory.overlay).toBeGreaterThan(70);
    expect(layerClass("talkHistory", "content")).toBe("z-[81]");
  });

  it("puts the Pro search above the Pro frame and below its activity editor", () => {
    expect(DRAWER_LAYERS.kidSearch.content).toBeGreaterThan(111);
    expect(DRAWER_LAYERS.kidSearch.content).toBeLessThan(DRAWER_LAYERS.kidActivityEditor.overlay);
  });

  it("puts the guided creator above Kid View Pro and below the picture workshop it opens", () => {
    expect(DRAWER_LAYERS.guidedCreate.overlay).toBeGreaterThan(111);
    expect(DRAWER_LAYERS.guidedCreate.content).toBeLessThan(DRAWER_LAYERS.stepEditor.overlay);
    expect(DRAWER_LAYERS.guidedCreate.content).toBeLessThan(DRAWER_LAYERS.imageWorkshop.overlay);
  });

  it("keeps the day's question above the full-screen kid view", () => {
    // Kid View renders at z-[100], its theme drawer at z-[200].
    expect(DRAWER_LAYERS.autoLogAsk.overlay).toBeGreaterThan(200);
  });
});
