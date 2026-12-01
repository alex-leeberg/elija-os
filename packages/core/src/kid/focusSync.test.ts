import { describe, expect, it } from "vitest";
import { EMPTY_FOCUS_STATE, createFocusReporter, focusReportReady, parentFocusOpen, reconcileFocusState, shouldApplyFocusCommand } from "./focusSync";
describe("free focus remote", () => {
  it("reports only after five stable seconds", () => {
    expect(focusReportReady(100, 5099)).toBe(false);
    expect(focusReportReady(100, 5100)).toBe(true);
  });
  it("a repeated same-target command is still a new command", () => {
    expect(shouldApplyFocusCommand(4, 5)).toBe(true);
    expect(shouldApplyFocusCommand(5, 5)).toBe(false);
    expect(shouldApplyFocusCommand(5, 4)).toBe(false);
  });
  it("child exit overrides the reported parent indicator without locking the child", () => {
    expect(parentFocusOpen({ ...EMPTY_FOCUS_STATE, commandSequence: 1, commandOpen: true, observedSequence: 1, observedOpen: false, observedAt: "2026-11-16T09:00:00Z" })).toBe(false);
  });
  it("an old observation cannot override a newer command", () => {
    expect(parentFocusOpen({ ...EMPTY_FOCUS_STATE, commandSequence: 2, commandOpen: true, observedSequence: 1, observedOpen: false, observedAt: "2026-11-16T09:00:00Z" })).toBe(true);
  });
  it("rejects late network snapshots and observations", () => {
    const current = { ...EMPTY_FOCUS_STATE, commandSequence: 2, observedAt: "2026-11-16T09:00:05Z" };
    expect(reconcileFocusState(current, { ...current, commandSequence: 1 })).toBe(current);
    expect(reconcileFocusState(current, { ...current, observedAt: "2026-11-16T09:00:04Z" })).toBe(current);
    expect(reconcileFocusState(current, { ...current, commandSequence: 3, observedAt: null }).commandSequence).toBe(3);
  });
  it("serializes delayed reports and coalesces rapid waiting changes to the latest tap", async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const sent: boolean[] = [];
    const report = createFocusReporter<boolean>(async (open) => {
      sent.push(open);
      if (sent.length === 1) await gate;
    }, () => true);
    const first = report(true);
    void report(false);
    void report(true);
    void report(false);
    expect(sent).toEqual([true]);
    release?.();
    await first;
    expect(sent).toEqual([true, false]);
  });
  it("drops waiting reports for an old command or a switched family", async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let sequence = 1;
    let family = "demo";
    const sent: number[] = [];
    const report = createFocusReporter<{ sequence: number; family: string }>(async (value) => {
      sent.push(value.sequence);
      await gate;
    }, (value) => value.sequence === sequence && value.family === family);
    const first = report({ sequence: 1, family: "demo" });
    void report({ sequence: 1, family: "demo" });
    sequence = 2;
    family = "other";
    release?.();
    await first;
    expect(sent).toEqual([1]);
  });
  it("recovers reporting after a failed request", async () => {
    const sent: boolean[] = [];
    const report = createFocusReporter<boolean>(async (open) => {
      sent.push(open);
      if (open) throw new Error("offline");
    }, () => true);
    await report(true);
    await report(false);
    expect(sent).toEqual([true, false]);
  });
  it("does not lose a report queued in the drain-completion microtask", async () => {
    const sent: boolean[] = [];
    const report = createFocusReporter<boolean>(async (open) => { sent.push(open); }, () => true);
    const first = report(true);
    queueMicrotask(() => { void report(false); });
    await first;
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(sent).toEqual([true, false]);
  });
});