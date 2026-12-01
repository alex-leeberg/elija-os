import { describe, expect, it } from "vitest";

import {
  ACCEPTED_IMAGE_MIME_TYPES,
  IMAGE_ACCEPT_ATTRIBUTE,
  IMAGE_PRESETS,
  IMAGE_QUALITY_LADDER,
  IMAGE_SOURCE_MAX_BYTES,
  downscaleLadder,
  imageExtension,
  scaledDimensions,
  socialCropRect,
  validateImageSource,
} from "./compressImage";

describe("IMAGE_PRESETS", () => {
  it("keeps kid-facing symbols smallest and heroes largest", () => {
    expect(IMAGE_PRESETS.symbol.maxDimension).toBeLessThan(IMAGE_PRESETS.hero.maxDimension);
    expect(IMAGE_PRESETS.avatar.maxDimension).toBeLessThan(IMAGE_PRESETS.hero.maxDimension);
    expect(IMAGE_PRESETS.hero.targetBytes).toBeLessThanOrEqual(500 * 1024);
  });

  it("never allows a hard cap below the target for any preset", () => {
    for (const preset of Object.values(IMAGE_PRESETS)) {
      expect(preset.hardMaxBytes).toBeGreaterThan(preset.targetBytes);
    }
  });

  it("keeps the symbol budget sharp enough for the retina active card", () => {
    expect(IMAGE_PRESETS.symbol).toMatchObject({
      maxDimension: 1600,
      targetBytes: 400 * 1024,
      hardMaxBytes: 800 * 1024,
    });
  });

  it("defines a share-safe 1200px preset", () => {
    expect(IMAGE_PRESETS.social).toMatchObject({ maxDimension: 1200, targetBytes: 350 * 1024 });
  });

  it("descends monotonically through the quality ladder", () => {
    for (let i = 1; i < IMAGE_QUALITY_LADDER.length; i += 1) {
      expect(IMAGE_QUALITY_LADDER[i]).toBeLessThan(IMAGE_QUALITY_LADDER[i - 1]);
    }
  });
});

describe("socialCropRect", () => {
  it("center-crops landscape and portrait photos to 1200:630", () => {
    const landscape = socialCropRect(2000, 1000);
    expect(landscape.height).toBe(1000);
    expect(landscape.width / landscape.height).toBeCloseTo(1200 / 630);
    expect(landscape.sx).toBeGreaterThan(0);
    const portrait = socialCropRect(1000, 2000);
    expect(portrait.width).toBe(1000);
    expect(portrait.width / portrait.height).toBeCloseTo(1200 / 630);
    expect(portrait.sy).toBeGreaterThan(0);
  });
});

describe("validateImageSource", () => {
  it("accepts normal photos including heic from iPhones", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic"]) {
      expect(validateImageSource({ type, size: 4_000_000 }).ok).toBe(true);
    }
  });

  it("rejects non-image types", () => {
    expect(validateImageSource({ type: "application/pdf", size: 1000 })).toEqual({
      ok: false,
      reason: "type",
    });
    expect(validateImageSource({ type: "", size: 1000 })).toEqual({ ok: false, reason: "type" });
  });

  it("rejects empty files before anything else", () => {
    expect(validateImageSource({ type: "image/png", size: 0 })).toEqual({
      ok: false,
      reason: "empty",
    });
  });

  it("rejects absurd source files at the boundary", () => {
    expect(validateImageSource({ type: "image/png", size: IMAGE_SOURCE_MAX_BYTES }).ok).toBe(true);
    expect(validateImageSource({ type: "image/png", size: IMAGE_SOURCE_MAX_BYTES + 1 })).toEqual({
      ok: false,
      reason: "size",
    });
  });

  it("is not case-sensitive about mime types", () => {
    expect(validateImageSource({ type: "IMAGE/JPEG", size: 100 }).ok).toBe(true);
  });
});

describe("scaledDimensions", () => {
  it("never upscales a small image", () => {
    expect(scaledDimensions(200, 100, 800)).toEqual({ width: 200, height: 100 });
  });

  it("scales the longest edge to the preset maximum", () => {
    expect(scaledDimensions(4000, 3000, 800)).toEqual({ width: 800, height: 600 });
    expect(scaledDimensions(3000, 4000, 800)).toEqual({ width: 600, height: 800 });
  });

  it("scales a 12 MP phone photo down for the hero preset", () => {
    expect(scaledDimensions(4032, 3024, 1920)).toEqual({ width: 1920, height: 1440 });
  });

  it("never collapses an extreme aspect ratio to zero", () => {
    expect(scaledDimensions(10_000, 3, 512)).toEqual({ width: 512, height: 1 });
  });

  it("returns zeros for undecodable dimensions", () => {
    expect(scaledDimensions(0, 0, 800)).toEqual({ width: 0, height: 0 });
  });
});

describe("imageExtension", () => {
  it("maps encoded mime types to storage extensions", () => {
    expect(imageExtension("image/webp")).toBe("webp");
    expect(imageExtension("image/png")).toBe("png");
    expect(imageExtension("image/avif")).toBe("avif");
    expect(imageExtension("image/jpeg")).toBe("jpg");
    expect(imageExtension("")).toBe("jpg");
  });
});

describe("IMAGE_ACCEPT_ATTRIBUTE", () => {
  it("lists every accepted mime type for the file picker", () => {
    for (const type of ACCEPTED_IMAGE_MIME_TYPES) {
      expect(IMAGE_ACCEPT_ATTRIBUTE).toContain(type);
    }
  });
});

describe("downscaleLadder", () => {
  it("draws straight to the target when the jump is 2x or less", () => {
    expect(downscaleLadder(3000, 2000, { width: 1600, height: 1067 })).toEqual([
      { width: 1600, height: 1067 },
    ]);
  });

  it("halves repeatedly before the final draw on big camera files", () => {
    const ladder = downscaleLadder(4032, 3024, { width: 1600, height: 1200 });
    expect(ladder.length).toBeGreaterThan(1);
    expect(ladder.at(-1)).toEqual({ width: 1600, height: 1200 });
    // every intermediate stage stays above the target
    for (const step of ladder.slice(0, -1)) {
      expect(step.width).toBeGreaterThan(1600);
    }
  });

  it("returns nothing for degenerate input", () => {
    expect(downscaleLadder(0, 0, { width: 10, height: 10 })).toEqual([]);
  });
});
