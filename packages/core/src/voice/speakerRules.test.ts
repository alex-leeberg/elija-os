import { describe, expect, it } from "vitest";
import { admitJob, MAX_PENDING_CHILD } from "./speakerRules";
import { flagVoiceRows } from "./voiceRuleFlags";

const tap = (text: string) => ({ kind: "talker" as const, sender: "child", dedupeKey: `talker:${text}` });

describe("speaker rules", () => {
  it("R1: the same waiting sentence is not queued twice", () => {
    expect(admitJob(tap("Später Auto fahren."), [tap("Später Auto fahren.")], [0], 0)).toEqual({ action: "coalesce" });
  });
  it("R1: no cooldown once the sentence was spoken (queue empty)", () => {
    expect(admitJob(tap("Ich möchte Baden."), [], [0], 0)).toMatchObject({ action: "admit", drop: [] });
  });
  it("R2: at most 3 child taps wait; the oldest is dropped", () => {
    const pending = [tap("a"), tap("b"), tap("c")];
    const d = admitJob(tap("d"), pending, [0], 10_000);
    expect(MAX_PENDING_CHILD).toBe(3);
    expect(d).toEqual({ action: "admit", drop: [0], code: "queue_full" });
  });
  it("R2: plan done/now lines are never dropped", () => {
    const pending = [{ kind: "bear" as const, protected: true, dedupeKey: "x" }, tap("b"), tap("c"), tap("e")];
    const d = admitJob(tap("d"), pending, [0], 10_000);
    expect(d).toEqual({ action: "admit", drop: [1], code: "queue_full" });
  });
  it("R3: more than 4 taps in 5 seconds keeps only the latest", () => {
    const d = admitJob(tap("e"), [tap("a"), tap("b")], [0, 1000, 2000, 3000, 4000], 4000);
    expect(d).toEqual({ action: "admit", drop: [0, 1], code: "panic_trimmed" });
  });
  it("R3: 4 taps in 5 seconds is not panic", () => {
    const d = admitJob(tap("e"), [tap("a")], [0, 1000, 2000, 3000], 3000);
    expect(d).toMatchObject({ code: null });
  });
  it("R4: a 'now' line without its 'done' line is flagged", () => {
    const row = (id: string, trigger: string, s: number) => ({ id, device_id: "k", trigger, text: id, outcome: "queued", reason: null, occurred_at: new Date(s * 1000).toISOString() });
    const flags = flagVoiceRows([row("a", "announce", 0), row("b", "done", 100), row("c", "announce", 102), row("d", "announce", 400)]);
    expect(flags.has("c")).toBe(false);
    expect(flags.get("d")).toEqual({ code: "R4", kind: "violation" });
  });
});

import { isRepeatOfPlaying } from "./speakerRules";
describe("R0 repeat tap", () => {
  it("ignores a tap on the sentence that is playing", () => {
    expect(isRepeatOfPlaying(tap("Ich möchte Auto fahren."), "talker:Ich möchte Auto fahren.")).toBe(true);
  });
  it("a different sentence still interrupts", () => {
    expect(isRepeatOfPlaying(tap("Ja."), "talker:Ich möchte Auto fahren.")).toBe(false);
  });
  it("nothing playing → admit", () => {
    expect(isRepeatOfPlaying(tap("Ja."), null)).toBe(false);
  });
});
