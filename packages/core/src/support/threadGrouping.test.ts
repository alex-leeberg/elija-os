import { describe, expect, it } from "vitest";

import { groupSupportThreads, isSystemThread, threadGroupKey } from "./threadGrouping";

describe("threadGrouping", () => {
  it("stacks repeated system alerts with the same subject newest-first", () => {
    const groups = groupSupportThreads([
      { id: "1", subject: "[System] Demo-Sandbox-Reset fehlgeschlagen", fromEmail: "system@elija.life", lastMessageAt: "2026-11-27T10:00:00Z" },
      { id: "2", subject: "[System] Demo-Sandbox-Reset fehlgeschlagen", fromEmail: "system@elija.life", lastMessageAt: "2026-11-27T12:00:00Z" },
      { id: "3", subject: "ElevenLabs-Guthaben aufgebraucht", fromEmail: "system@elija.life", lastMessageAt: "2026-11-27T11:00:00Z" },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.isStack).toBe(true);
    expect(groups[0]?.threads.map((t) => t.id)).toEqual(["2", "1"]);
    expect(groups[0]?.latest.id).toBe("2");
    expect(groups[1]?.isStack).toBe(false);
    expect(groups[1]?.latest.id).toBe("3");
  });

  it("keeps distinct customer threads separate", () => {
    const groups = groupSupportThreads([
      { id: "a", subject: "Frage zum Abo", fromEmail: "anna@example.com", lastMessageAt: "2026-11-27T10:00:00Z" },
      { id: "b", subject: "Frage zum Abo", fromEmail: "ben@example.com", lastMessageAt: "2026-11-27T11:00:00Z" },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.isStack).toBe(false);
    expect(groups[1]?.isStack).toBe(false);
  });

  it("detects system threads by email or [System] prefix", () => {
    expect(isSystemThread({ fromEmail: "system@elija.life", subject: "ElevenLabs" })).toBe(true);
    expect(isSystemThread({ fromEmail: "other@elija.life", subject: "[System] Alert" })).toBe(true);
    expect(isSystemThread({ fromEmail: "parent@example.com", subject: "Hallo" })).toBe(false);
  });

  it("produces identical keys regardless of Re:/Aw: prefixes", () => {
    const k1 = threadGroupKey({ fromEmail: "anna@example.com", subject: "Frage" });
    const k2 = threadGroupKey({ fromEmail: "anna@example.com", subject: "Re: Frage" });
    expect(k1).toBe(k2);
  });
});