import { describe, expect, it } from "vitest";

import { clipKey, clipStoragePath, normalizeSpokenText, textHash } from "./clipKey";

const FAMILY = "11111111-1111-4111-a111-111111111111";

describe("normalizeSpokenText", () => {
  it("collapses whitespace", () => {
    expect(normalizeSpokenText("  Jetzt   Garten. ")).toBe("Jetzt Garten.");
  });
});

describe("textHash", () => {
  it("is stable and differs per text", () => {
    expect(textHash("Jetzt Garten.")).toBe(textHash("Jetzt Garten."));
    expect(textHash("Jetzt Garten.")).not.toBe(textHash("Jetzt Auto fahren."));
  });
});

describe("clipKey", () => {
  const base = {
    locale: "de" as const,
    speaker: "bear" as const,
    voiceId: "bear-v1",
    text: "Jetzt Garten.",
  };

  it("ignores casing and stray whitespace", () => {
    expect(clipKey(base)).toBe(clipKey({ ...base, text: "  jetzt   garten.  " }));
  });

  it("separates speakers, locales and voices", () => {
    expect(clipKey({ ...base, speaker: "child" })).not.toBe(clipKey(base));
    expect(clipKey({ ...base, locale: "en" })).not.toBe(clipKey(base));
    expect(clipKey({ ...base, voiceId: "child-a" })).not.toBe(clipKey(base));
  });
});

describe("clipStoragePath", () => {
  it("is family-scoped and ends in .mp3", () => {
    const path = clipStoragePath(FAMILY, {
      locale: "de",
      speaker: "bear",
      voiceId: "bear-v1",
      text: "Jetzt Garten.",
    });
    expect(path.startsWith(`${FAMILY}/bear/de/bear-v1/`)).toBe(true);
    expect(path.endsWith(".mp3")).toBe(true);
  });

  it("changes when the sentence changes", () => {
    const a = clipStoragePath(FAMILY, {
      locale: "de",
      speaker: "bear",
      voiceId: "bear-v1",
      text: "Jetzt Garten.",
    });
    const b = clipStoragePath(FAMILY, {
      locale: "de",
      speaker: "bear",
      voiceId: "bear-v1",
      text: "Jetzt Auto fahren.",
    });
    expect(a).not.toBe(b);
  });
});
