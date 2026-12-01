import { describe, expect, it } from "vitest";

import {
  readImageDimensions,
  readJpegDimensions,
  readPngDimensions,
  readWebpDimensions,
} from "./imageHeader";

function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0, 0, 0, 13], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12); // "IHDR"
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function jpeg(width: number, height: number, withExif = false): Uint8Array {
  const parts: number[] = [0xff, 0xd8];
  if (withExif) {
    const payload = new Array(20).fill(0x00);
    parts.push(0xff, 0xe1, 0x00, payload.length + 2, ...payload);
  }
  parts.push(
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    ...new Array(8).fill(0),
  );
  return new Uint8Array(parts);
}

function webpVp8x(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(40);
  const ascii = (text: string, at: number) =>
    bytes.set([...text].map((c) => c.charCodeAt(0)), at);
  ascii("RIFF", 0);
  ascii("WEBP", 8);
  ascii("VP8X", 12);
  const w = width - 1;
  const h = height - 1;
  bytes.set([w & 0xff, (w >> 8) & 0xff, (w >> 16) & 0xff], 24);
  bytes.set([h & 0xff, (h >> 8) & 0xff, (h >> 16) & 0xff], 27);
  return bytes;
}

describe("readPngDimensions", () => {
  it("reads the IHDR size", () => {
    expect(readPngDimensions(png(1600, 1200))).toEqual({ width: 1600, height: 1200 });
  });

  it("refuses non-PNG and truncated data", () => {
    expect(readPngDimensions(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(readPngDimensions(jpeg(800, 800))).toBeNull();
  });
});

describe("readJpegDimensions", () => {
  it("reads the first SOF marker", () => {
    expect(readJpegDimensions(jpeg(800, 600))).toEqual({ width: 800, height: 600 });
  });

  it("skips metadata segments before the frame", () => {
    expect(readJpegDimensions(jpeg(1024, 1024, true))).toEqual({ width: 1024, height: 1024 });
  });

  it("returns null without a frame header", () => {
    expect(readJpegDimensions(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBeNull();
  });
});

describe("readWebpDimensions", () => {
  it("reads an extended-format canvas size", () => {
    expect(readWebpDimensions(webpVp8x(1600, 900))).toEqual({ width: 1600, height: 900 });
  });
});

describe("readImageDimensions", () => {
  it("detects the format on its own", () => {
    expect(readImageDimensions(png(1600, 1600))).toEqual({ width: 1600, height: 1600 });
    expect(readImageDimensions(jpeg(640, 480))).toEqual({ width: 640, height: 480 });
    expect(readImageDimensions(webpVp8x(320, 240))).toEqual({ width: 320, height: 240 });
    expect(readImageDimensions(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]))).toBeNull();
  });
});
