import { describe, expect, it } from "vitest";

import {
  CHECKOUT_CONFIRM_TIMEOUT_MS,
  isCheckoutSuccessMarker,
  resolveCheckoutWait,
  shouldPollCheckout,
} from "./checkoutConfirmation";

describe("resolveCheckoutWait", () => {
  it("waits for the webhook right after a successful checkout", () => {
    expect(resolveCheckoutWait({ paid: false, justCheckedOut: true, elapsedMs: 0 })).toBe(
      "confirming",
    );
  });

  it("REGRESSION: never shows the parking spot while payment may still land", () => {
    const wait = resolveCheckoutWait({ paid: false, justCheckedOut: true, elapsedMs: 30_000 });
    expect(wait).not.toBe("settled");
    expect(shouldPollCheckout(wait)).toBe(true);
  });

  it("stops waiting once the payment is visible", () => {
    expect(resolveCheckoutWait({ paid: true, justCheckedOut: true, elapsedMs: 10 })).toBe("settled");
  });

  it("gives up after the timeout", () => {
    expect(
      resolveCheckoutWait({
        paid: false,
        justCheckedOut: true,
        elapsedMs: CHECKOUT_CONFIRM_TIMEOUT_MS,
      }),
    ).toBe("timeout");
  });

  it("does not wait for accounts that never went through checkout", () => {
    expect(resolveCheckoutWait({ paid: false, justCheckedOut: false, elapsedMs: 0 })).toBe(
      "settled",
    );
  });
});

describe("isCheckoutSuccessMarker", () => {
  it("accepts only the success marker", () => {
    expect(isCheckoutSuccessMarker("success")).toBe(true);
    expect(isCheckoutSuccessMarker("Success")).toBe(true);
    expect(isCheckoutSuccessMarker("cancelled")).toBe(false);
    expect(isCheckoutSuccessMarker(undefined)).toBe(false);
  });
});
