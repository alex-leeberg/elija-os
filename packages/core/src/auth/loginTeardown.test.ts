import { describe, expect, it } from "vitest";

import { shouldTearDownDemo } from "./loginTeardown";

describe("shouldTearDownDemo", () => {
  it("waits while a sign-in attempt is merely pending", () => {
    expect(shouldTearDownDemo({})).toBe(false);
    expect(shouldTearDownDemo({ redirected: false, authenticated: false })).toBe(false);
  });

  it("tears down once the broker redirect is under way", () => {
    expect(shouldTearDownDemo({ redirected: true })).toBe(true);
  });

  it("tears down once a real session exists", () => {
    expect(shouldTearDownDemo({ authenticated: true })).toBe(true);
  });
});
