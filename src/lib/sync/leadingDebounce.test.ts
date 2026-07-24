import { describe, it, expect } from "vitest";

import { leadingDebounce, type LeadingDebounceTimers } from "./leadingDebounce";

function fakeTimers() {
  type Pending = { id: number; due: number; cb: () => void };
  const pending: Pending[] = [];
  let nextId = 1;
  let now = 0;
  const timers: LeadingDebounceTimers = {
    set: (cb, ms) => {
      const id = nextId++;
      pending.push({ id, due: now + ms, cb });
      return id;
    },
    clear: (handle) => {
      const idx = pending.findIndex((p) => p.id === handle);
      if (idx !== -1) pending.splice(idx, 1);
    },
  };
  return {
    timers,
    advance(ms: number) {
      now += ms;
      // Run all pending due timers in order (one-shot per id).
      while (true) {
        const idx = pending.findIndex((p) => p.due <= now);
        if (idx === -1) break;
        const [p] = pending.splice(idx, 1);
        p.cb();
      }
    },
  };
}

describe("leadingDebounce", () => {
  it("fires immediately on the first call", () => {
    const { timers } = fakeTimers();
    let calls = 0;
    const d = leadingDebounce(() => calls++, 250, timers);
    d.call();
    expect(calls).toBe(1);
  });

  it("coalesces a burst into exactly one leading + one trailing fire", () => {
    const f = fakeTimers();
    let calls = 0;
    const d = leadingDebounce(() => calls++, 250, f.timers);

    d.call();
    d.call();
    d.call();
    d.call();
    expect(calls).toBe(1);

    f.advance(250);
    expect(calls).toBe(2);

    // After trailing, no more pending fires unless we call again.
    f.advance(500);
    expect(calls).toBe(2);
  });

  it("a single call within window does NOT produce a trailing fire", () => {
    const f = fakeTimers();
    let calls = 0;
    const d = leadingDebounce(() => calls++, 250, f.timers);

    d.call();
    f.advance(250);
    expect(calls).toBe(1);
  });

  it("after cooldown elapses the next call is leading again", () => {
    const f = fakeTimers();
    let calls = 0;
    const d = leadingDebounce(() => calls++, 250, f.timers);

    d.call();
    f.advance(250);
    d.call();
    expect(calls).toBe(2);
  });

  it("cancel() suppresses the pending trailing fire", () => {
    const f = fakeTimers();
    let calls = 0;
    const d = leadingDebounce(() => calls++, 250, f.timers);

    d.call();
    d.call();
    d.cancel();
    f.advance(1000);
    expect(calls).toBe(1);
  });
});
