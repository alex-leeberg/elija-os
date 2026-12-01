import { describe, expect, it } from "vitest";
import { TALK_STUDIO_STEPS, canReadStudioJobs, resolveStudioThemePictureUrl, studioWordingReady, talkBatchPayload, talkTileLabel } from "./talkStudio";

describe("guided talker rules", () => {
  it("has four steps and rejects invalid sentences before saving", () => {
    expect(TALK_STUDIO_STEPS).toHaveLength(4);
    expect(studioWordingReady("Ich brauche Ruhe.", "Ruhe")).toBe(true);
    expect(studioWordingReady("", "Ruhe")).toBe(false);
    expect(studioWordingReady("https://example.com", "Ruhe")).toBe(false);
    expect(studioWordingReady("a".repeat(121), "Ruhe")).toBe(false);
  });
  it("keeps tile labels separate by language and falls back to the full sentence", () => {
    const pref = { tileLabels: { de: "Ruhe", en: "Quiet" } };
    expect(talkTileLabel(pref, "de", "Ich brauche Ruhe.")).toBe("Ruhe");
    expect(talkTileLabel(pref, "en-US", "I need quiet.")).toBe("Quiet");
    expect(talkTileLabel(undefined, "de", "Ich brauche Ruhe.")).toBe("Ich brauche Ruhe.");
  });
  it("distinguishes talker work from legacy activity work", () => {
    expect(talkBatchPayload(null)).toBeNull();
    expect(talkBatchPayload({ slotKey: "talk.custom.quiet", scope: "family", description: "Bear covers ears" })).toEqual({ slotKey: "talk.custom.quiet", scope: "family", description: "Bear covers ears" });
    expect(talkBatchPayload({ slotKey: "x", scope: "admin", description: "x" })).toBeNull();
  });
  it("polls existing sentences immediately but waits for a new draft and a useful image brief", () => {
    expect(canReadStudioJobs(true, false, false, "Bär putzt das Auto")).toBe(true);
    expect(canReadStudioJobs(true, true, false, "Bär putzt das Auto")).toBe(false);
    expect(canReadStudioJobs(true, true, true, "Bär putzt das Auto")).toBe(true);
    expect(canReadStudioJobs(false, false, false, "Bär putzt das Auto")).toBe(false);
    expect(canReadStudioJobs(true, false, false, "  x ")).toBe(false);
  });
  it("resolves theme pictures safely for new drafts and prefers family over global over draft", () => {
    expect(resolveStudioThemePictureUrl(null, undefined, "bears")).toBeNull();
    expect(resolveStudioThemePictureUrl(null, { bears: "https://cdn/draft.webp" }, "bears")).toBe("https://cdn/draft.webp");
    expect(resolveStudioThemePictureUrl({ bears: { globalUrl: "https://cdn/global.webp" } }, { bears: "https://cdn/draft.webp" }, "bears")).toBe("https://cdn/global.webp");
    expect(resolveStudioThemePictureUrl({ bears: { familyUrl: "https://cdn/fam.webp", globalUrl: "https://cdn/global.webp" } }, { bears: "https://cdn/draft.webp" }, "bears")).toBe("https://cdn/fam.webp");
  });
});