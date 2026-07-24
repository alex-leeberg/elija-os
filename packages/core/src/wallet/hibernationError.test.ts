import { describe, expect, it } from "vitest";

import {
  HIBERNATION_CODE,
  HIBERNATION_STATUS,
  isHibernationError,
  parseHibernationError,
  serializeHibernationPayload,
} from "./hibernationError";

describe("hibernation contract constants", () => {
  it("uses HTTP 402 and the HIBERNATION code", () => {
    expect(HIBERNATION_STATUS).toBe(402);
    expect(HIBERNATION_CODE).toBe("HIBERNATION");
  });
});

describe("serializeHibernationPayload", () => {
  it("defaults reason to empty-wallet and bearName to null", () => {
    expect(serializeHibernationPayload()).toEqual({
      code: "HIBERNATION",
      bearName: null,
      reason: "empty-wallet",
    });
  });

  it("passes through the bear name and reason", () => {
    expect(serializeHibernationPayload({ bearName: "Medo", reason: "over-budget" })).toEqual({
      code: "HIBERNATION",
      bearName: "Medo",
      reason: "over-budget",
    });
  });
});

describe("parseHibernationError", () => {
  it("returns null for unrelated values", () => {
    expect(parseHibernationError(null)).toBeNull();
    expect(parseHibernationError(undefined)).toBeNull();
    expect(parseHibernationError("nope")).toBeNull();
    expect(parseHibernationError(new Error("network down"))).toBeNull();
    expect(parseHibernationError({ code: "OTHER" })).toBeNull();
  });

  it("detects a raw payload object", () => {
    const parsed = parseHibernationError({
      code: "HIBERNATION",
      bearName: "Medo",
      reason: "empty-wallet",
    });
    expect(parsed).toEqual({ code: "HIBERNATION", bearName: "Medo", reason: "empty-wallet" });
  });

  it("normalizes an unknown reason to empty-wallet", () => {
    const parsed = parseHibernationError({ code: "HIBERNATION", reason: "weird" });
    expect(parsed?.reason).toBe("empty-wallet");
  });

  it("extracts the payload from an Error carrying JSON in .message", () => {
    const err = new Error(JSON.stringify({ code: "HIBERNATION", bearName: "Bruno" }));
    const parsed = parseHibernationError(err);
    expect(parsed).toEqual({ code: "HIBERNATION", bearName: "Bruno", reason: "empty-wallet" });
  });

  it("falls back to substring match on the Error message", () => {
    const parsed = parseHibernationError(new Error("Server responded HIBERNATION"));
    expect(parsed).toEqual({ code: "HIBERNATION", bearName: null, reason: "empty-wallet" });
  });
});

describe("isHibernationError", () => {
  it("mirrors parseHibernationError as a boolean", () => {
    expect(isHibernationError({ code: "HIBERNATION" })).toBe(true);
    expect(isHibernationError(new Error("boom"))).toBe(false);
  });
});
