import { describe, expect, it } from "vitest";

import { resolveOnboardingGate, shouldRedirectToWelcome } from "./onboardingGate";

describe("resolveOnboardingGate", () => {
  it("guides a paid account through the unfinished setup", () => {
    expect(resolveOnboardingGate({ paid: true, onboardingComplete: false })).toBe("guided");
  });

  it("REGRESSION: an existing paying family never sees the overlay again", () => {
    expect(resolveOnboardingGate({ paid: true, onboardingComplete: true })).toBe("free");
  });

  it("parks an account whose purchase never completed", () => {
    expect(resolveOnboardingGate({ paid: false, onboardingComplete: false })).toBe("parked");
  });

  it("never gates the public demo sandbox", () => {
    expect(
      resolveOnboardingGate({ paid: false, onboardingComplete: false, isDemoTenant: true }),
    ).toBe("free");
  });

  it("never gates founder tooling accounts", () => {
    expect(
      resolveOnboardingGate({ paid: false, onboardingComplete: false, isFounder: true }),
    ).toBe("free");
  });
});

describe("shouldRedirectToWelcome", () => {
  it("redirects gated modes away from the app", () => {
    expect(shouldRedirectToWelcome("guided", "/admin/live")).toBe(true);
    expect(shouldRedirectToWelcome("parked", "/admin/settings")).toBe(true);
  });

  it("does not loop on the welcome route itself", () => {
    expect(shouldRedirectToWelcome("guided", "/welcome")).toBe(false);
    expect(shouldRedirectToWelcome("guided", "/welcome/")).toBe(false);
  });

  it("leaves free accounts alone", () => {
    expect(shouldRedirectToWelcome("free", "/admin/live")).toBe(false);
  });
});
