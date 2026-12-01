import { describe, expect, it } from "vitest";

import { describeSignInMethods } from "./signInMethods";

describe("describeSignInMethods", () => {
  it("reports nothing for an empty identity list", () => {
    expect(describeSignInMethods([])).toEqual({
      hasGoogle: false,
      hasPassword: false,
      canUnlink: false,
      providers: [],
    });
    expect(describeSignInMethods(null).providers).toEqual([]);
    expect(describeSignInMethods(undefined).hasGoogle).toBe(false);
  });

  it("detects a Google-only account and forbids unlinking it", () => {
    const result = describeSignInMethods([{ provider: "google" }]);
    expect(result.hasGoogle).toBe(true);
    expect(result.hasPassword).toBe(false);
    expect(result.canUnlink).toBe(false);
  });

  it("detects a password-only account and forbids unlinking it", () => {
    const result = describeSignInMethods([{ provider: "email" }]);
    expect(result.hasPassword).toBe(true);
    expect(result.hasGoogle).toBe(false);
    expect(result.canUnlink).toBe(false);
  });

  it("allows unlinking once both methods exist", () => {
    const result = describeSignInMethods([{ provider: "email" }, { provider: "Google" }]);
    expect(result.hasGoogle).toBe(true);
    expect(result.hasPassword).toBe(true);
    expect(result.canUnlink).toBe(true);
    expect(result.providers).toEqual(["email", "google"]);
  });

  it("ignores blank providers and de-duplicates", () => {
    const result = describeSignInMethods([
      { provider: "google" },
      { provider: " google " },
      { provider: "" },
      null,
      undefined,
    ]);
    expect(result.providers).toEqual(["google"]);
    expect(result.canUnlink).toBe(false);
  });
});
