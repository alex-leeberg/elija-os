import { describe, expect, it } from "vitest";

import {
  cmsMediaPassthroughPath,
  isAbsoluteMediaRef,
  safeCmsMediaPath,
  safeScienceMediaPath,
  scienceCoverShareUrl,
  stableMediaUrl,
  storageObjectKeyFromUrl,
} from "./storagePath";

describe("safeCmsMediaPath", () => {
  it("accepts a normal hero object key", () => {
    expect(safeCmsMediaPath("hero/abc-123.webp")).toEqual({
      ok: true,
      path: "hero/abc-123.webp",
    });
  });

  it("accepts a feature photo key, including its history folder", () => {
    expect(safeCmsMediaPath("feature/talker/1757500000000.webp")).toEqual({
      ok: true,
      path: "feature/talker/1757500000000.webp",
    });
  });

  it("strips leading slashes", () => {
    expect(safeCmsMediaPath("/hero/a.webp")).toEqual({ ok: true, path: "hero/a.webp" });
  });

  it("decodes percent-encoded splats", () => {
    expect(safeCmsMediaPath("hero%2Fa.webp")).toEqual({ ok: true, path: "hero/a.webp" });
  });

  it("rejects traversal in any form", () => {
    expect(safeCmsMediaPath("hero/../../secret.png").ok).toBe(false);
    expect(safeCmsMediaPath("hero/%2e%2e/secret.png").ok).toBe(false);
    expect(safeCmsMediaPath("../hero/a.png")).toEqual({ ok: false, reason: "traversal" });
  });

  it("rejects absolute and protocol-relative URLs", () => {
    expect(safeCmsMediaPath("https://evil.example/x.png")).toEqual({
      ok: false,
      reason: "absolute",
    });
    expect(safeCmsMediaPath("//evil.example/x.png")).toEqual({ ok: false, reason: "absolute" });
  });

  it("rejects keys outside the allowed CMS prefixes (other buckets/folders)", () => {
    expect(safeCmsMediaPath("medical-documents/scan.png")).toEqual({
      ok: false,
      reason: "prefix",
    });
    expect(safeCmsMediaPath("symbols/kid.png")).toEqual({ ok: false, reason: "prefix" });
  });

  it("rejects query strings, fragments, backslashes and null bytes", () => {
    expect(safeCmsMediaPath("hero/a.png?token=x").ok).toBe(false);
    expect(safeCmsMediaPath("hero/a.png#f").ok).toBe(false);
    expect(safeCmsMediaPath("hero\\a.png").ok).toBe(false);
    expect(safeCmsMediaPath("hero/a\0.png").ok).toBe(false);
  });

  it("rejects empty and over-long keys", () => {
    expect(safeCmsMediaPath("")).toEqual({ ok: false, reason: "empty" });
    expect(safeCmsMediaPath("/")).toEqual({ ok: false, reason: "empty" });
    expect(safeCmsMediaPath(null)).toEqual({ ok: false, reason: "empty" });
    expect(safeCmsMediaPath(`hero/${"a".repeat(400)}.png`)).toEqual({
      ok: false,
      reason: "length",
    });
  });

  it("rejects exotic characters that could confuse storage", () => {
    expect(safeCmsMediaPath("hero/a b.png")).toEqual({ ok: false, reason: "charset" });
  });
});

describe("cmsMediaPassthroughPath", () => {
  it("builds the stable public path", () => {
    expect(cmsMediaPassthroughPath("hero/a.webp")).toBe("/api/public/cms-image/hero/a.webp");
    expect(cmsMediaPassthroughPath("/hero/a.webp")).toBe("/api/public/cms-image/hero/a.webp");
  });
});

describe("isAbsoluteMediaRef", () => {
  it("detects external references that must pass through untouched", () => {
    expect(isAbsoluteMediaRef("https://cdn.example/x.png")).toBe(true);
    expect(isAbsoluteMediaRef("data:image/png;base64,AAA")).toBe(true);
    expect(isAbsoluteMediaRef("hero/a.png")).toBe(false);
    expect(isAbsoluteMediaRef(null)).toBe(false);
  });
});

describe("storageObjectKeyFromUrl", () => {
  it("recovers the key from a legacy public storage URL", () => {
    expect(
      storageObjectKeyFromUrl(
        "https://abc.supabase.co/storage/v1/object/public/avatars/user-1/12.webp",
        "avatars",
      ),
    ).toBe("user-1/12.webp");
  });

  it("recovers the key from a signed storage URL", () => {
    expect(
      storageObjectKeyFromUrl(
        "https://abc.supabase.co/storage/v1/object/sign/avatars/user-1/12.webp?token=x",
        "avatars",
      ),
    ).toBe("user-1/12.webp");
  });

  it("passes through external URLs (Google profile photos)", () => {
    expect(storageObjectKeyFromUrl("https://lh3.googleusercontent.com/a/x", "avatars")).toBeNull();
  });

  it("ignores other buckets and traversal", () => {
    expect(
      storageObjectKeyFromUrl("https://abc.supabase.co/storage/v1/object/public/cms/hero/a.jpg", "avatars"),
    ).toBeNull();
    expect(
      storageObjectKeyFromUrl("https://abc.supabase.co/storage/v1/object/public/avatars/../x", "avatars"),
    ).toBeNull();
  });

  it("returns null for empty or non-URL refs", () => {
    expect(storageObjectKeyFromUrl(null, "avatars")).toBeNull();
    expect(storageObjectKeyFromUrl("user-1/12.webp", "avatars")).toBeNull();
  });
});

describe("stableMediaUrl", () => {
  const allow = (origin: string | null | undefined) =>
    origin === "https://elija.life" || origin === "https://www.elija.life";
  const FALLBACK = "https://elija.life";

  it("uses the request origin when it is allowlisted", () => {
    expect(stableMediaUrl("hero/a.webp", "https://www.elija.life", FALLBACK, allow)).toBe(
      "https://www.elija.life/api/public/cms-image/hero/a.webp",
    );
  });

  it("falls back to the canonical origin when the origin is unusable", () => {
    for (const origin of [null, undefined, "", "not-a-url", "https://evil.example"]) {
      expect(stableMediaUrl("hero/a.webp", origin, FALLBACK, allow)).toBe(
        "https://elija.life/api/public/cms-image/hero/a.webp",
      );
    }
  });

  it("never returns a relative value", () => {
    const url = stableMediaUrl("og/x.webp", null, FALLBACK, allow);
    expect(url).not.toBeNull();
    expect(url!.startsWith("https://")).toBe(true);
  });

  it("passes external absolute refs through untouched", () => {
    expect(stableMediaUrl("https://cdn.example/x.png", null, FALLBACK, allow)).toBe(
      "https://cdn.example/x.png",
    );
  });

  it("returns null for rejected keys and empty refs", () => {
    expect(stableMediaUrl("medical-documents/scan.png", null, FALLBACK, allow)).toBeNull();
    expect(stableMediaUrl("hero/../secret.png", null, FALLBACK, allow)).toBeNull();
    expect(stableMediaUrl(null, null, FALLBACK, allow)).toBeNull();
  });

  it("strips a trailing slash on the base origin", () => {
    expect(stableMediaUrl("hero/a.webp", null, "https://elija.life/", allow)).toBe(
      "https://elija.life/api/public/cms-image/hero/a.webp",
    );
  });
});

describe("founder avatar prefix", () => {
  it("accepts founder/ keys so the pricing portrait can be served publicly", () => {
    expect(safeCmsMediaPath("founder/abc-123.jpg")).toEqual({
      ok: true,
      path: "founder/abc-123.jpg",
    });
  });

  it("still rejects unknown prefixes", () => {
    expect(safeCmsMediaPath("founders/abc.jpg").ok).toBe(false);
  });
});

describe("safeScienceMediaPath", () => {
  it("accepts study artwork prefixes", () => {
    expect(safeScienceMediaPath("cover/abc-123.jpg")).toEqual({ ok: true, path: "cover/abc-123.jpg" });
    expect(safeScienceMediaPath("/card/x.png")).toEqual({ ok: true, path: "card/x.png" });
    expect(safeScienceMediaPath("derivation/y.jpeg").ok).toBe(true);
  });

  it("rejects hostile input", () => {
    expect(safeScienceMediaPath("")).toEqual({ ok: false, reason: "empty" });
    expect(safeScienceMediaPath("https://evil.test/x.jpg")).toEqual({ ok: false, reason: "absolute" });
    expect(safeScienceMediaPath("cover/../../secret.jpg")).toEqual({ ok: false, reason: "traversal" });
    expect(safeScienceMediaPath("cover/x.jpg?token=1")).toEqual({ ok: false, reason: "illegal" });
    expect(safeScienceMediaPath("private/x.jpg")).toEqual({ ok: false, reason: "prefix" });
    expect(safeScienceMediaPath(`cover/${"a".repeat(320)}.jpg`)).toEqual({ ok: false, reason: "length" });
    expect(safeScienceMediaPath("cover/ünïcode.jpg")).toEqual({ ok: false, reason: "charset" });
  });
});

describe("scienceCoverShareUrl", () => {
  it("builds an absolute passthrough URL", () => {
    expect(scienceCoverShareUrl("cover/a.jpg", "https://elija.life/")).toBe(
      "https://elija.life/api/public/science-image/cover/a.jpg",
    );
  });

  it("returns null for missing or unsafe paths", () => {
    expect(scienceCoverShareUrl(null, "https://elija.life")).toBeNull();
    expect(scienceCoverShareUrl("../x.jpg", "https://elija.life")).toBeNull();
  });
});
