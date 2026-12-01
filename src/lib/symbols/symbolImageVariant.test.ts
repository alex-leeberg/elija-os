import { describe, expect, it } from "vitest";

import {
  clampSymbolImageWidth,
  symbolImageWidthFor,
  SYMBOL_IMAGE_WIDTHS,
} from "./symbolImageVariant.functions";

describe("symbol image variant ladder", () => {
  it("snaps up to the next ladder step so the render cache stays small", () => {
    expect(clampSymbolImageWidth(64)).toBe(256);
    expect(clampSymbolImageWidth(257)).toBe(512);
    expect(clampSymbolImageWidth(1024)).toBe(1024);
    expect(clampSymbolImageWidth(9000)).toBe(1600);
  });

  it("accounts for pixel density — a 460 px card on retina needs 1600", () => {
    expect(symbolImageWidthFor(460, 1)).toBe(512);
    expect(symbolImageWidthFor(460, 2)).toBe(1024);
    expect(symbolImageWidthFor(460, 3)).toBe(1600);
  });

  it("caps density at 3 so a freak dpr cannot ask for more than the ladder", () => {
    expect(symbolImageWidthFor(460, 8)).toBe(1600);
  });

  it("survives nonsense inputs without asking for a bogus size", () => {
    expect(symbolImageWidthFor(0, 0)).toBe(256);
    expect(symbolImageWidthFor(Number.NaN, Number.NaN)).toBe(256);
  });

  it("never exceeds the largest upload the compressor may produce (1600 px)", () => {
    expect(Math.max(...SYMBOL_IMAGE_WIDTHS)).toBe(1600);
  });
});
