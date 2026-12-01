import { describe, expect, it } from "vitest";

import { hasPendingOAuthRedirect, TimeoutError, withTimeout } from "./withTimeout";
import { classifyVerifyFailure } from "./verifyFailure";

describe("withTimeout", () => {
  it("resolves when the promise settles in time", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 50)).resolves.toBe("ok");
  });

  it("rejects a hung promise instead of hanging forever", async () => {
    await expect(withTimeout(new Promise(() => {}), 10)).rejects.toBeInstanceOf(TimeoutError);
  });

  it("propagates the original rejection", async () => {
    await expect(withTimeout(Promise.reject(new Error("boom")), 50)).rejects.toThrow("boom");
  });

  it("produces a failure the verifier classifies as transient (never a sign-out)", () => {
    expect(classifyVerifyFailure(new TimeoutError(1000))).toBe("transient");
  });
});

describe("hasPendingOAuthRedirect", () => {
  it("detects implicit-hash and PKCE-code returns", () => {
    expect(hasPendingOAuthRedirect("https://elija.life/admin#access_token=abc&expires_in=3600")).toBe(true);
    expect(hasPendingOAuthRedirect("https://elija.life/admin?code=xyz")).toBe(true);
    expect(hasPendingOAuthRedirect("https://elija.life/admin#error=access_denied")).toBe(true);
  });

  it("is false for ordinary URLs", () => {
    expect(hasPendingOAuthRedirect("https://elija.life/admin?intent=signup&next=pricing")).toBe(false);
    expect(hasPendingOAuthRedirect("https://elija.life/")).toBe(false);
    expect(hasPendingOAuthRedirect(undefined)).toBe(false);
    expect(hasPendingOAuthRedirect("not a url")).toBe(false);
  });
});
