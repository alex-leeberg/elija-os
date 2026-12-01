import { describe, expect, it } from "vitest";

import { mapAuthError, suggestsSignIn } from "./authErrorCopy";

describe("mapAuthError", () => {
  it.each([
    ["Invalid login credentials", "invalidCredentials"],
    ["User already registered", "alreadyRegistered"],
    ["Password should be at least 6 characters", "weakPassword"],
    ["Password is known to be weak and easy to guess", "weakPassword"],
    ["Unable to validate email address: invalid format", "invalidEmail"],
    ["email rate limit exceeded", "rateLimited"],
    ["Email not confirmed", "emailNotConfirmed"],
    ["Failed to fetch", "network"],
    ["something exploded", "generic"],
    ["", "generic"],
  ])("maps %s", (input, expected) => {
    expect(mapAuthError(new Error(input))).toBe(expected);
  });

  it("handles non-error input", () => {
    expect(mapAuthError(null)).toBe("generic");
  });
});

describe("suggestsSignIn", () => {
  it("only suggests sign-in for existing accounts", () => {
    expect(suggestsSignIn("alreadyRegistered")).toBe(true);
    expect(suggestsSignIn("invalidCredentials")).toBe(false);
  });
});
