import { describe, expect, it } from "vitest";

import { LOGIN_RETURN_FALLBACK, oauthReturnTarget, sanitizeLoginReturnPath } from "./loginReturnPath";

describe("sanitizeLoginReturnPath", () => {
  it("keeps a same-origin path with query", () => {
    expect(sanitizeLoginReturnPath("/admin/plan?tab=today")).toBe("/admin/plan?tab=today");
    expect(sanitizeLoginReturnPath("/")).toBe("/");
  });

  it("falls back for anything that could leave the origin", () => {
    for (const evil of [
      "//evil.example",
      "/\\evil.example",
      "https://evil.example",
      "http://evil.example/admin",
      "admin/plan",
      "",
      "   ",
      null,
      undefined,
    ]) {
      expect(sanitizeLoginReturnPath(evil)).toBe(LOGIN_RETURN_FALLBACK);
    }
  });

  it("trims incidental whitespace", () => {
    expect(sanitizeLoginReturnPath("  /admin/live  ")).toBe("/admin/live");
  });
});

describe("oauthReturnTarget", () => {
  it("routes protected screens through the public /login door", () => {
    expect(oauthReturnTarget("/admin/plan?tab=today")).toBe(
      "/login?next=%2Fadmin%2Fplan%3Ftab%3Dtoday",
    );
  });

  it("preserves nested kid-view state through the public login door", () => {
    expect(oauthReturnTarget("/admin/live?view=kid")).toBe(
      "/login?next=%2Fadmin%2Flive%3Fview%3Dkid",
    );
  });

  it("returns to public paths directly", () => {
    expect(oauthReturnTarget("/")).toBe("/");
    expect(oauthReturnTarget("/p/kontakt")).toBe("/p/kontakt");
  });

  it("falls back for unsafe input", () => {
    expect(oauthReturnTarget("https://evil.example")).toBe(LOGIN_RETURN_FALLBACK);
  });
});
