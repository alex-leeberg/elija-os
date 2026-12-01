import { describe, expect, it } from "vitest";

import { countUnreadThreads, isThreadUnread, unreadBadgeLabel } from "./unreadThreads";

const base = {
  isSpam: false,
  status: "open" as const,
  deleted: false,
  lastInboundAt: "2026-10-14T10:00:00Z",
  founderSeenAt: null,
};

describe("isThreadUnread", () => {
  it("counts a never-opened thread with an inbound mail", () => {
    expect(isThreadUnread(base)).toBe(true);
  });
  it("is read once opened after the last inbound mail", () => {
    expect(isThreadUnread({ ...base, founderSeenAt: "2026-10-14T10:05:00Z" })).toBe(false);
  });
  it("is unread again when a new mail arrives after opening", () => {
    expect(isThreadUnread({ ...base, founderSeenAt: "2026-10-14T09:00:00Z" })).toBe(true);
  });
  it("ignores spam, closed and deleted threads", () => {
    expect(isThreadUnread({ ...base, isSpam: true })).toBe(false);
    expect(isThreadUnread({ ...base, status: "closed" })).toBe(false);
    expect(isThreadUnread({ ...base, deleted: true })).toBe(false);
  });
  it("counts pending threads with a fresh customer reply", () => {
    expect(countUnreadThreads([base, { ...base, status: "pending" }, { ...base, isSpam: true }])).toBe(2);
  });
  it("counts a stack of repeated system alerts as +1", () => {
    const alert = {
      ...base,
      subject: "[System] Demo-Sandbox-Reset fehlgeschlagen",
      fromEmail: "system@elija.life",
    };
    const voiceAlert = {
      ...base,
      subject: "ElevenLabs-Guthaben aufgebraucht",
      fromEmail: "system@elija.life",
    };
    const customer = {
      ...base,
      subject: "Hilfe bei der Einrichtung",
      fromEmail: "eltern@example.com",
    };
    expect(countUnreadThreads([alert, alert, alert, voiceAlert, voiceAlert, customer])).toBe(3);
  });
});

describe("unreadBadgeLabel", () => {
  it("hides at zero and caps at 9+", () => {
    expect(unreadBadgeLabel(0)).toBeNull();
    expect(unreadBadgeLabel(3)).toBe("3");
    expect(unreadBadgeLabel(12)).toBe("9+");
  });
});
