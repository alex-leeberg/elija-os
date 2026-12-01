import { describe, expect, it } from "vitest";

import { FOUNDER_EMAILS } from "./roleTiers";
import {
  mayUseSharedGoogleConnection,
  mayUseSharedGoogleConnectionForTier,
} from "./sharedConnectorPolicy";

describe("mayUseSharedGoogleConnection", () => {
  it("allows the founder-owned tenant", () => {
    expect(mayUseSharedGoogleConnection({ ownerEmail: FOUNDER_EMAILS[0] })).toBe(true);
  });

  it("REGRESSION: a paying customer tenant may NOT read the shared calendar/Drive", () => {
    expect(mayUseSharedGoogleConnection({ ownerEmail: "new.customer@example.com" })).toBe(false);
  });

  it("refuses tenants with no resolvable owner (sandbox, demo, orphaned)", () => {
    expect(mayUseSharedGoogleConnection({ ownerEmail: null })).toBe(false);
    expect(mayUseSharedGoogleConnection({ ownerEmail: "" })).toBe(false);
    expect(mayUseSharedGoogleConnection({ ownerEmail: undefined })).toBe(false);
  });

  it("honours an injected founder list", () => {
    expect(
      mayUseSharedGoogleConnection({
        ownerEmail: "ops@example.com",
        founderEmails: ["ops@example.com"],
      }),
    ).toBe(true);
  });

  it("maps tiers to the same rule", () => {
    expect(mayUseSharedGoogleConnectionForTier("founder")).toBe(true);
    expect(mayUseSharedGoogleConnectionForTier("family_super_admin")).toBe(false);
    expect(mayUseSharedGoogleConnectionForTier("member")).toBe(false);
  });
});
