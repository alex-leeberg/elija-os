import { describe, expect, it } from "vitest";

import { enqueueTalkOutbox, readTalkOutbox, removeTalkOutbox } from "./talkOutbox";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe("talk outbox", () => {
  it("keeps stable events once and sends urgent entries first", () => {
    const storage = memoryStorage();
    enqueueTalkOutbox(storage, { eventId: "a", phraseId: "feeling.happy", locale: "de", urgency: "normal", createdAt: "2026-09-08T10:00:00Z" });
    enqueueTalkOutbox(storage, { eventId: "b", phraseId: "wrong.help", locale: "de", urgency: "urgent", createdAt: "2026-09-08T10:01:00Z" });
    enqueueTalkOutbox(storage, { eventId: "b", phraseId: "wrong.help", locale: "de", urgency: "urgent", createdAt: "2026-09-08T10:01:00Z" });
    expect(readTalkOutbox(storage).map((entry) => entry.eventId)).toEqual(["b", "a"]);
  });

  it("removes an acknowledged event", () => {
    const storage = memoryStorage();
    enqueueTalkOutbox(storage, { eventId: "a", phraseId: "wrong.help", locale: "en", urgency: "urgent", createdAt: "2026-09-08T10:00:00Z" });
    removeTalkOutbox(storage, "a");
    expect(readTalkOutbox(storage)).toEqual([]);
  });
});