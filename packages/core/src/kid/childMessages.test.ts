import { describe, expect, it } from "vitest";

import {
  KID_MESSAGE_SOURCE,
  activeKidMessages,
  classifyKidMessage,
  kidMessageCount,
  stripQuotes,
} from "./childMessages";

const NOW = Date.parse("2026-09-01T12:00:00.000Z");

function row(over: Partial<Parameters<typeof activeKidMessages>[0][number]> = {}) {
  return {
    id: over.id ?? "a",
    body: over.body ?? "„Ich möchte nicht Auto fahren.“",
    createdAt: over.createdAt ?? "2026-09-01T11:50:00.000Z",
    acknowledgedAt: over.acknowledgedAt ?? null,
    metadata: over.metadata ?? { source: KID_MESSAGE_SOURCE, kind: "refuse", label: "Auto fahren" },
  };
}

describe("child messages inbox", () => {
  it("recognizes a modular recording without a misleading single-clip key", () => {
    const [msg] = activeKidMessages([row({ metadata: { source: KID_MESSAGE_SOURCE, voice_clip_keys: ["carrier", "label"] } })], NOW);
    expect(msg?.hasVoice).toBe(true);
  });
  it("keeps a fresh, unread kid message", () => {
    const [msg] = activeKidMessages([row()], NOW);
    expect(msg.kind).toBe("refuse");
    expect(msg.sentence).toBe("Ich möchte nicht Auto fahren.");
    expect(msg.label).toBe("Auto fahren");
  });

  it("keeps older messages of the day (nothing expires on its own)", () => {
    expect(kidMessageCount([row({ createdAt: "2026-09-01T06:05:00.000Z" })], NOW)).toBe(1);
    expect(kidMessageCount([row({ createdAt: "2026-09-01T11:01:00.000Z" })], NOW)).toBe(1);
  });

  it("ignores rows dated in the future (clock skew)", () => {
    expect(kidMessageCount([row({ createdAt: "2026-09-01T12:30:00.000Z" })], NOW)).toBe(0);
  });


  it("keeps dismissed sentences for a finished day (history is a record)", () => {
    const dismissed = [row({ acknowledgedAt: "2026-09-01T11:55:00.000Z" })];
    expect(activeKidMessages(dismissed, NOW, { includeDismissed: true })).toHaveLength(1);
    // A foreign source stays out even in the history.
    expect(
      activeKidMessages([row({ metadata: { source: "agent" } })], NOW, { includeDismissed: true }),
    ).toHaveLength(0);
  });

  it("drops dismissed messages and foreign sources", () => {
    expect(kidMessageCount([row({ acknowledgedAt: "2026-09-01T11:55:00.000Z" })], NOW)).toBe(0);
    expect(kidMessageCount([row({ metadata: { source: "agent" } })], NOW)).toBe(0);
  });

  it("stacks newest first", () => {
    const msgs = activeKidMessages(
      [
        row({ id: "old", createdAt: "2026-09-01T11:30:00.000Z" }),
        row({ id: "new", createdAt: "2026-09-01T11:58:00.000Z" }),
      ],
      NOW,
    );
    expect(msgs.map((m) => m.id)).toEqual(["new", "old"]);
  });

  it("classifies unknown kinds as other and strips quotes safely", () => {
    expect(classifyKidMessage("nope")).toBe("other");
    expect(stripQuotes("")).toBe("");
    expect(stripQuotes('"Hallo"')).toBe("Hallo");
  });

  it("keeps structured talker urgency and energy suggestions", () => {
    const [msg] = activeKidMessages([
      row({
        metadata: {
          source: KID_MESSAGE_SOURCE,
          kind: "talk:wrong.help",
          phrase_id: "wrong.help",
          area: "wrong",
          talk_urgency: "urgent",
          energy_hint: { delta: -1, reasonKey: "talk.energyHint.reduce" },
        },
      }),
    ], NOW);
    expect(msg.urgency).toBe("urgent");
    expect(msg.phraseId).toBe("wrong.help");
    expect(msg.energyHint?.delta).toBe(-1);
  });
});

describe("classifyKidMessage", () => {
  it("labels every signal the child can send from the pause control", () => {
    for (const kind of ["refuse", "want", "pause", "continue", "help", "delay", "flow"] as const) {
      expect(classifyKidMessage(kind)).toBe(kind);
    }
  });

  it("falls back to a plain sentence for curated talker phrases and junk", () => {
    expect(classifyKidMessage("talk:body.tired")).toBe("other");
    expect(classifyKidMessage(null)).toBe("other");
    expect(classifyKidMessage(undefined)).toBe("other");
  });
});
