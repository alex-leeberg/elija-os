import { describe, expect, it } from "vitest";
import { livePastPreviewIndex, liveRenderStartIndex, type LivePreviewNode } from "./liveNavi";

const item = (status: string, extra: Record<string, unknown> = {}): LivePreviewNode => ({ kind: "item", item: { status, ...extra } });

describe("livePastPreviewIndex", () => {
  it("picks the last completed or vetoed row before Now", () => {
    const nodes = [item("completed"), item("planned", { vetoedAt: "x" }), { kind: "gap" } as const, item("planned")];
    expect(livePastPreviewIndex(nodes, 3)).toBe(1);
  });
  it("never picks an open row", () => {
    expect(livePastPreviewIndex([item("planned"), item("planned")], 2)).toBe(-1);
  });
  it("skips routine children and treats a closed routine as one card", () => {
    const nodes = [item("completed"), item("completed", { parentItemId: "r" }), item("planned")];
    expect(livePastPreviewIndex(nodes, 2)).toBe(0);
  });
  it("shows nothing when Now is first", () => {
    expect(livePastPreviewIndex([item("completed")], 0)).toBe(-1);
  });
});

describe("liveRenderStartIndex stays the firm start contract", () => {
  it("starts at Now on live today and renders all once revealed", () => {
    expect(liveRenderStartIndex({ liveToday: true, nested: false, revealed: false, nowNodeIndex: 4 })).toBe(4);
    expect(liveRenderStartIndex({ liveToday: true, nested: false, revealed: true, nowNodeIndex: 4 })).toBe(0);
    expect(liveRenderStartIndex({ liveToday: false, nested: false, revealed: false, nowNodeIndex: 4 })).toBe(0);
  });
});
