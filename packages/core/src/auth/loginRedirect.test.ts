import { describe, expect, it } from "vitest";

import {
  LOGIN_DEFAULT_NEXT,
  loginOAuthReturnPath,
  resolveLoginDestination,
  resolveLoginNext,
  resolveOverlayLoginDestination,
} from "./loginRedirect";

describe("resolveLoginDestination", () => {
  it("holds the splash until the session read answers", () => {
    expect(
      resolveLoginDestination({ hasSession: null, isSandbox: false, familyState: "checking" }),
    ).toBe("splash");
  });

  it("shows the form when nobody is signed in", () => {
    expect(
      resolveLoginDestination({ hasSession: false, isSandbox: false, familyState: "checking" }),
    ).toBe("form");
  });

  it("shows the form when nobody is signed in even after retries", () => {
    expect(
      resolveLoginDestination({
        hasSession: false,
        isSandbox: false,
        familyState: "offline",
        retriesExhausted: true,
      }),
    ).toBe("form");
  });

  it("tears down the sandbox session before showing the form", () => {
    expect(
      resolveLoginDestination({ hasSession: true, isSandbox: true, familyState: "ready" }),
    ).toBe("signout-then-form");
  });

  it("sends a real signed-in customer straight into the app", () => {
    expect(
      resolveLoginDestination({ hasSession: true, isSandbox: false, familyState: "ready" }),
    ).toBe("redirect");
  });

  it("waits while the tenant is still resolving", () => {
    expect(
      resolveLoginDestination({ hasSession: true, isSandbox: false, familyState: "checking" }),
    ).toBe("splash");
  });

  it("waits — never falls back to the form — while a held session retries", () => {
    expect(
      resolveLoginDestination({ hasSession: true, isSandbox: false, familyState: "offline" }),
    ).toBe("splash");
  });

  it("lets a held session through once the tenant read keeps failing", () => {
    expect(
      resolveLoginDestination({
        hasSession: true,
        isSandbox: false,
        familyState: "offline",
        retriesExhausted: true,
      }),
    ).toBe("redirect");
  });
});

describe("resolveLoginNext", () => {
  it("defaults when nothing was requested", () => {
    expect(resolveLoginNext(null)).toBe(LOGIN_DEFAULT_NEXT);
    expect(resolveLoginNext(undefined)).toBe(LOGIN_DEFAULT_NEXT);
    expect(resolveLoginNext("")).toBe(LOGIN_DEFAULT_NEXT);
  });

  it("honours admin paths, including query and hash", () => {
    expect(resolveLoginNext("/admin/settings")).toBe("/admin/settings");
    expect(resolveLoginNext("/admin")).toBe("/admin");
    expect(resolveLoginNext("/admin/timeline?day=2026-08-02")).toBe(
      "/admin/timeline?day=2026-08-02",
    );
  });

  it("rejects non-admin app paths", () => {
    expect(resolveLoginNext("/science")).toBe(LOGIN_DEFAULT_NEXT);
    expect(resolveLoginNext("/administrator")).toBe(LOGIN_DEFAULT_NEXT);
  });

  it("rejects open-redirect shapes", () => {
    expect(resolveLoginNext("https://evil.com/admin/live")).toBe(LOGIN_DEFAULT_NEXT);
    expect(resolveLoginNext("//evil.com/admin/live")).toBe(LOGIN_DEFAULT_NEXT);
    expect(resolveLoginNext("/\\evil.com")).toBe(LOGIN_DEFAULT_NEXT);
    expect(resolveLoginNext("javascript:alert(1)")).toBe(LOGIN_DEFAULT_NEXT);
    expect(resolveLoginNext("/admin/live\n/x")).toBe(LOGIN_DEFAULT_NEXT);
  });
});

describe("loginOAuthReturnPath", () => {
  it("always returns to the public /login door, never a protected path", () => {
    expect(loginOAuthReturnPath("/admin/settings")).toBe("/login?next=%2Fadmin%2Fsettings");
    expect(loginOAuthReturnPath(null)).toBe(
      `/login?next=${encodeURIComponent(LOGIN_DEFAULT_NEXT)}`,
    );
    for (const candidate of ["/admin", "/admin/live", "https://evil.com/admin", null, "/science"]) {
      const path = loginOAuthReturnPath(candidate);
      expect(path.startsWith("/login?")).toBe(true);
      expect(path.startsWith("/admin")).toBe(false);
    }
  });

  it("preserves funnel params from the current search and overrides next", () => {
    expect(loginOAuthReturnPath("/admin/live", "?intent=signup&next=/evil")).toBe(
      "/login?intent=signup&next=%2Fadmin%2Flive",
    );
    expect(loginOAuthReturnPath("/admin/live", "intent=signup")).toBe(
      "/login?intent=signup&next=%2Fadmin%2Flive",
    );
  });
});

describe("resolveOverlayLoginDestination", () => {
  it("keeps an admin deep link, including kid-view state", () => {
    expect(resolveOverlayLoginDestination("/admin/live?view=kid")).toBe(
      "/admin/live?view=kid",
    );
  });

  it("enters the signed-in home when the overlay opened over a public screen", () => {
    expect(resolveOverlayLoginDestination("/")).toBe(LOGIN_DEFAULT_NEXT);
    expect(resolveOverlayLoginDestination("/science")).toBe(LOGIN_DEFAULT_NEXT);
  });
});
