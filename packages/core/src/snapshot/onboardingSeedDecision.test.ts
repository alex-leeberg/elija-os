import { describe, expect, it } from "vitest";

import { decideOnboardingSeed } from "./onboardingSeedDecision";

const TEMPLATE = "00000000-0000-4000-a000-00000000de02";
const base = {
  targetFamilyId: "fam-1",
  templateFamilyId: TEMPLATE,
  alreadySeededAt: null,
  isNewCustomerCheckout: true,
};

describe("decideOnboardingSeed", () => {
  it("seeds a brand new paying customer", () => {
    expect(decideOnboardingSeed(base)).toEqual({ seed: true });
  });

  it("never seeds twice (Stripe retries the same webhook)", () => {
    expect(
      decideOnboardingSeed({ ...base, alreadySeededAt: "2026-07-30T06:00:00.000Z" }),
    ).toEqual({ seed: false, reason: "already-seeded" });
  });

  it("skips renewals / add-on purchases", () => {
    expect(decideOnboardingSeed({ ...base, isNewCustomerCheckout: false })).toEqual({
      seed: false,
      reason: "not-new-customer",
    });
  });

  it("never clones the template into itself", () => {
    expect(decideOnboardingSeed({ ...base, targetFamilyId: TEMPLATE })).toEqual({
      seed: false,
      reason: "is-template",
    });
  });

  it("fails closed without a family", () => {
    expect(decideOnboardingSeed({ ...base, targetFamilyId: null })).toEqual({
      seed: false,
      reason: "no-family",
    });
  });
});
