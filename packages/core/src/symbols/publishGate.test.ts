import { describe, expect, it } from "vitest";

import { evaluatePublishGate, MIN_PUBLISH_COVERAGE, resolveUploadContentType } from "./publishGate";

const base = {
  isOwner: true,
  visibility: "private" as const,
  moderationState: "clean" as const,
  personalPhotoCount: 0,
  shareableCount: 58,
};

describe("evaluatePublishGate", () => {
  it("allows a clean, owned, AI-based set", () => {
    expect(evaluatePublishGate(base)).toEqual({ ok: true });
  });

  it("blocks non-owners", () => {
    expect(evaluatePublishGate({ ...base, isOwner: false })).toEqual({
      ok: false,
      reason: "not-owner",
    });
  });

  it("blocks sets containing personal photos", () => {
    expect(evaluatePublishGate({ ...base, personalPhotoCount: 1 })).toEqual({
      ok: false,
      reason: "contains-personal-photos",
    });
  });

  it("blocks photorealistic sets from the public store", () => {
    expect(evaluatePublishGate({ ...base, designType: "photo" })).toEqual({
      ok: false,
      reason: "photo-style-not-shareable",
    });
  });

  it("allows vector sets explicitly declaring their render style", () => {
    expect(evaluatePublishGate({ ...base, designType: "vector" })).toEqual({ ok: true });
  });

  it("blocks already shared sets", () => {
    expect(evaluatePublishGate({ ...base, visibility: "community" })).toEqual({
      ok: false,
      reason: "already-shared",
    });
  });

  it("blocks archived sets even when owned and clean", () => {
    expect(evaluatePublishGate({ ...base, moderationState: "archived" })).toEqual({
      ok: false,
      reason: "archived",
    });
  });

  it("requires a minimum shareable coverage", () => {
    expect(evaluatePublishGate({ ...base, shareableCount: MIN_PUBLISH_COVERAGE - 1 })).toEqual({
      ok: false,
      reason: "insufficient-coverage",
    });
    expect(evaluatePublishGate({ ...base, shareableCount: MIN_PUBLISH_COVERAGE })).toEqual({
      ok: true,
    });
  });

  it("honours a custom minimum", () => {
    expect(evaluatePublishGate({ ...base, shareableCount: 2, minCoverage: 2 })).toEqual({ ok: true });
  });
});

describe("resolveUploadContentType", () => {
  it("only trusts an explicit ai_based declaration", () => {
    expect(resolveUploadContentType("ai_based")).toBe("ai_based");
  });

  it("defaults to the safe option", () => {
    expect(resolveUploadContentType("personal_photo")).toBe("personal_photo");
    expect(resolveUploadContentType(null)).toBe("personal_photo");
    expect(resolveUploadContentType(undefined)).toBe("personal_photo");
  });
});

describe("curator exemption and provenance", () => {
  it("lets the curator publish a photo set", () => {
    expect(evaluatePublishGate({ ...base, designType: "photo", isCurator: true })).toEqual({
      ok: true,
    });
  });

  it("still blocks personal photos for the curator", () => {
    expect(
      evaluatePublishGate({ ...base, personalPhotoCount: 1, isCurator: true }),
    ).toEqual({ ok: false, reason: "contains-personal-photos" });
  });

  it("never republishes a derivative of a shared set", () => {
    for (const originVisibility of ["official", "community"] as const) {
      expect(evaluatePublishGate({ ...base, originVisibility })).toEqual({
        ok: false,
        reason: "derived-from-shared",
      });
      expect(evaluatePublishGate({ ...base, originVisibility, isCurator: true })).toEqual({
        ok: false,
        reason: "derived-from-shared",
      });
    }
  });

  it("ignores a private origin", () => {
    expect(evaluatePublishGate({ ...base, originVisibility: "private" })).toEqual({ ok: true });
  });
});
