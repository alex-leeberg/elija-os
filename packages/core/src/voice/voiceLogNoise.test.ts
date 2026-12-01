import { describe, expect, it } from "vitest";
import { rememberId, shouldLogTalkerDecision } from "./voiceLogNoise";

describe("voice log noise", () => {
  it("does not log backlog chat-only messages on startup", () => {
    expect(shouldLogTalkerDecision({ messageCreatedAtMs: 100, mountedAtMs: 200, chatOnly: true, alreadyLogged: false })).toBe(false);
  });
  it("logs a new chat-only message once", () => {
    expect(shouldLogTalkerDecision({ messageCreatedAtMs: 300, mountedAtMs: 200, chatOnly: true, alreadyLogged: false })).toBe(true);
    expect(shouldLogTalkerDecision({ messageCreatedAtMs: 300, mountedAtMs: 200, chatOnly: true, alreadyLogged: true })).toBe(false);
  });
  it("still logs an old message that actually plays", () => {
    expect(shouldLogTalkerDecision({ messageCreatedAtMs: 100, mountedAtMs: 200, chatOnly: false, alreadyLogged: false })).toBe(true);
  });
  it("keeps the remembered list bounded", () => {
    let list: string[] = [];
    for (let i = 0; i < 5; i++) list = rememberId(list, String(i), 3);
    expect(list).toEqual(["2", "3", "4"]);
    expect(rememberId(list, "3", 3)).toEqual(["2", "3", "4"]);
  });
});
