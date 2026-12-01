import { describe, expect, it } from "vitest";
import { audibleClipRange } from "./audioJoin";

describe("building-block audio joins", () => {
  it("removes silent edges with a 12ms safety margin, retaining internal pauses", () => {
    const data = new Float32Array(1000);
    data.fill(0.1, 200, 400);
    data.fill(0.1, 600, 800);
    expect(audibleClipRange([data], 1000)).toEqual({ start: 188, end: 812 });
  });
  it("keeps sound present on any channel", () => {
    expect(audibleClipRange([new Float32Array(1000), new Float32Array(1000).fill(0.1)], 1000))
      .toEqual({ start: 0, end: 1000 });
  });
  it("never strips more than 350ms or collapses a silent recording", () => {
    expect(audibleClipRange([new Float32Array(2000)], 1000)).toEqual({ start: 338, end: 1662 });
    expect(audibleClipRange([], 1000)).toEqual({ start: 0, end: 0 });
  });
});