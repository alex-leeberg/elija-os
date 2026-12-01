import { describe, expect, it } from "vitest";

import { cleanOAuthErrorUrl, readOAuthCallbackError } from "./oauthCallback";

describe("readOAuthCallbackError", () => {
  it("classifies the production code-exchange failure from the hash", () => {
    expect(
      readOAuthCallbackError(
        "https://elija.life/login?next=%2Fadmin%2Flive%3Fview%3Dkid#error=server_error&error_description=failed+to+exchange+authorization+code&state=secret",
      ),
    ).toEqual({ kind: "exchange", code: "server_error" });
  });

  it("recognizes a cancelled consent flow", () => {
    expect(readOAuthCallbackError("https://elija.life/login?error=access_denied")).toEqual({
      kind: "denied",
      code: "access_denied",
    });
  });

  it("ignores ordinary login and successful PKCE callback URLs", () => {
    expect(readOAuthCallbackError("https://elija.life/login?next=%2Fadmin%2Flive")).toBeNull();
    expect(readOAuthCallbackError("https://elija.life/login?code=one-time-code")).toBeNull();
  });
});

describe("cleanOAuthErrorUrl", () => {
  it("removes OAuth internals but preserves the exact intended destination", () => {
    expect(
      cleanOAuthErrorUrl(
        "https://elija.life/login?next=%2Fadmin%2Flive%3Fview%3Dkid#error=server_error&error_description=failed+to+exchange+authorization+code&state=secret",
      ),
    ).toBe("/login?next=%2Fadmin%2Flive%3Fview%3Dkid");
  });

  it("preserves signup and pricing funnel parameters", () => {
    expect(
      cleanOAuthErrorUrl(
        "https://elija.life/login?intent=signup&next=pricing&error=server_error&error_description=failed",
      ),
    ).toBe("/login?intent=signup&next=pricing");
  });
});