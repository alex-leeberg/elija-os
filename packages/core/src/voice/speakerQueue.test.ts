import { describe, expect, it } from "vitest";
import { createSpeakerQueue, type SpeakerJob, type SpeakerOutcome } from "./speakerQueue";

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}
const job = (kind: SpeakerJob["kind"], play: SpeakerJob["play"], owner = {}): SpeakerJob => ({ kind, owner, play, allowed: () => "allowed" });
describe("shared speaker", () => {
  it("finishes a real line before priority parent, bear, talker; same priority stays FIFO", async () => {
    const queue = createSpeakerQueue();
    const end = deferred<SpeakerOutcome>();
    const order: string[] = [];
    const first = queue.enqueue(job("bear", () => { order.push("done"); return end.promise; }));
    const add = (kind: SpeakerJob["kind"], name: string) => queue.enqueue(job(kind, async () => { order.push(name); return "played"; }));
    const rest = [add("talker", "child"), add("bear", "now"), add("parent_audio", "parent1"), add("parent_audio", "parent2")];
    expect(order).toEqual(["done"]);
    end.resolve("played");
    await Promise.all([first, ...rest]);
    expect(order).toEqual(["done", "parent1", "parent2", "now", "child"]);
  });
  it("only explicit child tap interrupts; waits for aborted player to release", async () => {
    const queue = createSpeakerQueue();
    const first = queue.enqueue(job("bear", (signal) => new Promise((resolve) => signal.addEventListener("abort", () => resolve("interrupted")))));
    const tap = queue.enqueue({ ...job("talker", async () => "played"), interrupt: true });
    expect(await first).toBe("interrupted");
    expect(await tap).toBe("played");
  });
  it("rechecks mute while queued and logs it without playing", async () => {
    const queue = createSpeakerQueue();
    const end = deferred<SpeakerOutcome>();
    const first = queue.enqueue(job("bear", () => end.promise));
    let muted = false;
    let played = false;
    const next = queue.enqueue({ ...job("talker", async () => { played = true; return "played"; }), allowed: () => muted ? "muted" : "allowed" });
    muted = true;
    end.resolve("played");
    await first;
    expect(await next).toBe("muted");
    expect(played).toBe(false);
  });
  it("parent-only bear is skipped", async () => {
    const queue = createSpeakerQueue();
    let played = false;
    expect(await queue.enqueue({ ...job("bear", async () => { played = true; return "played"; }), allowed: () => "skipped" })).toBe("skipped");
    expect(played).toBe(false);
  });
  it("closing one owner never stops another owner", async () => {
    const queue = createSpeakerQueue();
    const end = deferred<SpeakerOutcome>();
    const active = queue.enqueue(job("parent_audio", () => end.promise));
    const kid = {};
    const waiting = queue.enqueue(job("bear", async () => "played", kid));
    queue.cancelOwner(kid);
    expect(await waiting).toBe("skipped");
    end.resolve("played");
    expect(await active).toBe("played");
  });
  it("never dedupes repeated activities or different cards", async () => {
    const queue = createSpeakerQueue();
    let count = 0;
    await Promise.all(Array.from({ length: 3 }, () => queue.enqueue(job("bear", async () => { count++; return "played"; }))));
    expect(count).toBe(3);
  });
  it("two devices have independent speakers", async () => {
    const first = createSpeakerQueue();
    const second = createSpeakerQueue();
    const end = deferred<SpeakerOutcome>();
    const running = first.enqueue(job("bear", () => end.promise));
    expect(await second.enqueue(job("bear", async () => "played"))).toBe("played");
    end.resolve("played");
    await running;
  });
  it("a failed clip releases the speaker and logs both queued and failed", async () => {
    const queue = createSpeakerQueue();
    const outcomes: string[] = [];
    const failed = queue.enqueue({ ...job("bear", async () => { throw new Error("missing clip"); }), report: (outcome) => outcomes.push(outcome) });
    const next = queue.enqueue(job("bear", async () => "played"));
    expect(await failed).toBe("failed");
    expect(await next).toBe("played");
    expect(outcomes).toEqual(["queued", "failed"]);
  });
  it("view suppression while waiting drops the stale line without touching the next card", async () => {
    const queue = createSpeakerQueue();
    const end = deferred<SpeakerOutcome>();
    const active = queue.enqueue(job("parent_audio", () => end.promise));
    let kidOpen = true;
    const stale = queue.enqueue({ ...job("bear", async () => "played"), allowed: () => kidOpen ? "allowed" : "skipped" });
    kidOpen = false;
    end.resolve("played");
    await active;
    expect(await stale).toBe("skipped");
    expect(await queue.enqueue(job("talker", async () => "played"))).toBe("played");
  });
});
import { targetsDevice } from "./speakerQueue";
describe("speaker targets (step 3 groundwork)", () => {
  it("plays on this device when no target is given", () => {
    expect(targetsDevice(undefined, "ipad-kitchen")).toBe(true);
  });
  it("plays only on listed devices", () => {
    const t = { kind: "devices" as const, deviceIds: ["ipad-kitchen"] };
    expect(targetsDevice(t, "ipad-kitchen")).toBe(true);
    expect(targetsDevice(t, "phone-papa")).toBe(false);
  });
});

describe("cancelWaitingKey (R4 stale)", () => {
  it("drops a waiting 'Jetzt X.' tap but never a protected line", async () => {
    const { createSpeakerQueue } = await import("./speakerQueue");
    const q = createSpeakerQueue();
    let release!: () => void;
    const owner = {};
    const base = { owner, allowed: () => "allowed" as const };
    const first = q.enqueue({ ...base, kind: "bear", play: () => new Promise((r) => { release = () => r("played"); }) });
    const stale = q.enqueue({ ...base, kind: "bear", dedupeKey: "bear:Jetzt Anziehen.", play: async () => "played" });
    const guarded = q.enqueue({ ...base, kind: "bear", protected: true, dedupeKey: "bear:Anziehen ist fertig.", play: async () => "played" });
    q.cancelWaitingKey("bear:Jetzt Anziehen.", "R4 stale");
    q.cancelWaitingKey("bear:Anziehen ist fertig.", "R4 stale");
    release();
    expect(await stale).toBe("skipped");
    expect(await guarded).toBe("played");
    await first;
  });
});
