import { describe, expect, it } from "vitest";

import { classifyAutoLogFailure, shouldRetryAutoLogSave } from "./saveFailure";

describe("classifyAutoLogFailure", () => {
  it("names an expired sign-in", () => {
    expect(classifyAutoLogFailure(new Error("admin-auth-required"))).toBe("auth");
    expect(classifyAutoLogFailure(new Error("Not signed in"))).toBe("auth");
    expect(classifyAutoLogFailure(new Error("JWT expired"))).toBe("auth");
    expect(classifyAutoLogFailure("Unauthorized")).toBe("auth");
  });

  it("treats a refused entry as a write failure", () => {
    expect(classifyAutoLogFailure(new Error("autolog-write-failed:nutrition-tag-not-found"))).toBe(
      "write",
    );
    expect(classifyAutoLogFailure(new Error("autolog-missing-option"))).toBe("write");
  });

  it("falls back to write for anything unreadable", () => {
    expect(classifyAutoLogFailure(null)).toBe("write");
    expect(classifyAutoLogFailure(new Error(""))).toBe("write");
  });
});

describe("shouldRetryAutoLogSave", () => {
  it("retries an expired sign-in exactly once", () => {
    expect(shouldRetryAutoLogSave(new Error("admin-auth-required"), 0)).toBe(true);
    expect(shouldRetryAutoLogSave(new Error("admin-auth-required"), 1)).toBe(false);
  });

  it("never retries a refused entry", () => {
    expect(shouldRetryAutoLogSave(new Error("autolog-write-failed:x"), 0)).toBe(false);
  });
});
