import { describe, expect, it } from "vitest";
import { BatchCompletionTracker, type CompletionRow } from "./batchCompletion";

const row = (setId: string, status: string, done = 0, id = setId): CompletionRow => ({ setId, job: { id, status, done } });

describe("guided editor image completion", () => {
  it("does not announce historic completed images", () => {
    expect(new BatchCompletionTracker().update([row("klar", "done", 1)])).toEqual([]);
  });
  it("groups all finished theme images and announces the group only once", () => {
    const tracker = new BatchCompletionTracker();
    tracker.update([row("klar", "running"), row("bear", "running")]);
    expect(tracker.update([row("klar", "done", 1), row("bear", "running")])).toEqual([]);
    expect(tracker.update([row("klar", "done", 1), row("bear", "done", 1)])).toEqual(["klar", "bear"]);
    expect(tracker.update([row("klar", "done", 1), row("bear", "done", 1)])).toEqual([]);
  });
  it("does not claim failed or cancelled images are ready", () => {
    const tracker = new BatchCompletionTracker();
    tracker.update([row("klar", "running"), row("bear", "running")]);
    expect(tracker.update([row("klar", "done", 0), row("bear", "cancelled")])).toEqual([]);
  });
  it("announces another generation of the same theme and resumed jobs", () => {
    const tracker = new BatchCompletionTracker();
    tracker.update([row("klar", "done", 1, "old")]);
    tracker.update([row("klar", "paused", 0, "new")]);
    expect(tracker.update([row("klar", "done", 1, "new")])).toEqual(["klar"]);
  });
});