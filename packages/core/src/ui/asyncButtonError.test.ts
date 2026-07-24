import { describe, expect, it } from "vitest";
import { resolveAsyncButtonError } from "./asyncButtonError";

describe("resolveAsyncButtonError", () => {
  it("calls formatter when errorToast is a function", () => {
    const msg = resolveAsyncButtonError(new Error("boom"), (e) => `X:${(e as Error).message}`);
    expect(msg).toBe("X:boom");
  });
  it("uses literal string when errorToast is a string", () => {
    expect(resolveAsyncButtonError(new Error("boom"), "nope")).toBe("nope");
  });
  it("falls back to Error.message when no override", () => {
    expect(resolveAsyncButtonError(new Error("db down"), undefined)).toBe("db down");
  });
  it("falls back to generic copy for non-Error values", () => {
    expect(resolveAsyncButtonError("string thrown", undefined)).toBe("Something went wrong");
    expect(resolveAsyncButtonError(null, undefined, "Custom fallback")).toBe("Custom fallback");
  });
});
