import { describe, expect, it } from "vitest";

import {
  DEFAULT_APP_ORIGIN,
  isAllowedOrigin,
  resolveAppUrl,
  resolvePublicCtaUrl,
  safeReturnOrigin,
} from "./appUrl";

describe("isAllowedOrigin", () => {
  it("accepts connected domains and lovable hosts", () => {
    for (const origin of [
      "https://elija.life",
      "https://www.elija.life",
      "https://elija.lifestyyle.com",
      "https://elija.lovable.app",
      "https://id-preview--abc.lovable.app",
      "https://abc.lovableproject.com",
      "http://localhost:8080",
    ]) {
      expect(isAllowedOrigin(origin), origin).toBe(true);
    }
  });

  it("rejects unknown, malformed, and non-http origins", () => {
    for (const origin of [
      null,
      undefined,
      "",
      "not-a-url",
      "https://evil.com",
      "https://elija.life.evil.com",
      "javascript:alert(1)",
    ]) {
      expect(isAllowedOrigin(origin as string | null)).toBe(false);
    }
  });
});

describe("safeReturnOrigin", () => {
  it("passes allowlisted origins through, stripped to the origin", () => {
    expect(safeReturnOrigin("https://elija.life/admin?x=1")).toBe("https://elija.life");
    expect(safeReturnOrigin("http://localhost:8080")).toBe("http://localhost:8080");
  });

  it("falls back for anything not allowlisted", () => {
    expect(safeReturnOrigin("https://evil.com")).toBe(DEFAULT_APP_ORIGIN);
    expect(safeReturnOrigin(undefined)).toBe(DEFAULT_APP_ORIGIN);
    expect(safeReturnOrigin("garbage")).toBe(DEFAULT_APP_ORIGIN);
  });
});

describe("resolveAppUrl", () => {
  it("prefers the configured origin", () => {
    expect(
      resolveAppUrl({ configuredOrigin: "https://elija.life", currentOrigin: "https://x.lovable.app" }),
    ).toBe("https://elija.life/admin");
  });

  it("stays same-origin when no configured origin exists", () => {
    expect(resolveAppUrl({ currentOrigin: "https://elija.life" })).toBe("https://elija.life/admin");
  });

  it("never emits an unresolvable host", () => {
    expect(resolveAppUrl({ currentOrigin: "https://evil.com" })).toBe(
      `${DEFAULT_APP_ORIGIN}/admin`,
    );
    expect(resolveAppUrl({})).toBe(`${DEFAULT_APP_ORIGIN}/admin`);
  });

  it("honours a custom path", () => {
    expect(resolveAppUrl({ currentOrigin: "https://elija.life", path: "/auth" })).toBe(
      "https://elija.life/auth",
    );
  });
});

describe("resolvePublicCtaUrl", () => {
  it("keeps the visitor on the branded canonical origin", () => {
    expect(resolvePublicCtaUrl({ currentOrigin: "https://elija.life" })).toBe(
      "https://elija.life/admin",
    );
    expect(resolvePublicCtaUrl({ currentOrigin: "https://www.elija.life" })).toBe(
      "https://elija.life/admin",
    );
    // Never mid-funnel onto a *.lovable.app URL.
    expect(resolvePublicCtaUrl({ currentOrigin: "https://elija.lifestyyle.com" })).toBe(
      "https://elija.life/admin",
    );
  });


  it("stays put on preview/localhost and on app hosts", () => {
    expect(resolvePublicCtaUrl({ currentOrigin: "http://localhost:8080" })).toBe(
      "http://localhost:8080/admin",
    );
    expect(resolvePublicCtaUrl({ currentOrigin: "https://app.elija.life" })).toBe(
      "https://app.elija.life/admin",
    );
  });

  it("honours a configured app origin", () => {
    expect(
      resolvePublicCtaUrl({
        currentOrigin: "https://elija.life",
        configuredOrigin: "https://app.elija.life",
      }),
    ).toBe("https://app.elija.life/admin");
  });
});
