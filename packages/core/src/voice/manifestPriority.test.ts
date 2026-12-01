import { describe, expect, it } from "vitest";
import { rankManifestClips } from "./manifestPriority";
import { isVoiceQuotaError } from "./voiceQuota";

describe("rankManifestClips", () => {
  const clips = [{ text: "Jetzt Garten." }, { text: "Ich möchte Apfel." }, { text: "Ich möchte Nudeln." }, { text: "Jetzt Knete spielen." }];
  it("puts today's plan first, then most-used talker lines, then the rest", () => {
    const out = rankManifestClips(clips, {
      todayLabels: ["Knete spielen"],
      usage: new Map([["Ich möchte Nudeln.", 9], ["Ich möchte Apfel.", 2]]),
    });
    expect(out.map((c) => c.text)).toEqual(["Jetzt Knete spielen.", "Ich möchte Nudeln.", "Ich möchte Apfel.", "Jetzt Garten."]);
  });
  it("never drops a clip", () => {
    expect(rankManifestClips(clips, {})).toHaveLength(4);
  });
  it("prioritizes carrier phrases ahead of today's plan and usage", () => {
    const out = rankManifestClips(
      [{ text: "Jetzt Garten." }, { text: "Jetzt Knete spielen." }, { text: "Ich möchte" }, { text: "Jetzt" }],
      {
        carrierTexts: ["Jetzt", "Ich möchte"],
        todayLabels: ["Knete spielen"],
        usage: new Map([["Jetzt Garten.", 10]]),
      },
    );
    expect(out.map((c) => c.text)).toEqual(["Ich möchte", "Jetzt", "Jetzt Knete spielen.", "Jetzt Garten."]);
  });
});

describe("isVoiceQuotaError", () => {
  it("detects exhausted credit", () => {
    expect(isVoiceQuotaError(401, '{"detail":{"status":"quota_exceeded"}}')).toBe(true);
    expect(isVoiceQuotaError(402, "")).toBe(true);
  });
  it("ignores ordinary failures", () => {
    expect(isVoiceQuotaError(400, "invalid voice")).toBe(false);
    expect(isVoiceQuotaError(401, "invalid api key")).toBe(false);
  });
});

describe("rankManifestClips quotes", () => {
  it("matches usage stored with German quotes", () => {
    const ranked = rankManifestClips(
      [{ text: "Ich möchte Apfel." }, { text: "Ich möchte Wasser trinken." }] as any,
      { usage: new Map([["„Ich möchte Wasser trinken.“", 5]]) } as any,
    );
    expect((ranked[0] as any).text).toBe("Ich möchte Wasser trinken.");
  });
});
