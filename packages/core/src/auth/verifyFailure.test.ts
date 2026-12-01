import { describe, expect, it } from "vitest";

import { classifyVerifyFailure, verifyRetryDelayMs } from "./verifyFailure";

describe("classifyVerifyFailure", () => {
  it("treats explicit server rejections as rejected", () => {
    expect(classifyVerifyFailure(new Error("unauthorized-admin-email"))).toBe("rejected");
    expect(classifyVerifyFailure(new Error("admin-auth-required"))).toBe("rejected");
    expect(classifyVerifyFailure("JWT expired")).toBe("rejected");
  });

  it("treats worker saturation and transport noise as transient", () => {
    expect(classifyVerifyFailure(new Error("Too many dynamic workers."))).toBe("transient");
    expect(classifyVerifyFailure(new Error("Failed to fetch"))).toBe("transient");
    expect(classifyVerifyFailure(new Error("502 Bad Gateway"))).toBe("transient");
    expect(classifyVerifyFailure(new Error("request timed out"))).toBe("transient");
  });

  it("defaults unknown failures to transient so a valid session survives", () => {
    expect(classifyVerifyFailure(new Error("something weird"))).toBe("transient");
    expect(classifyVerifyFailure(undefined)).toBe("transient");
  });
});

describe("verifyRetryDelayMs", () => {
  it("backs off exponentially and caps", () => {
    expect(verifyRetryDelayMs(0)).toBe(600);
    expect(verifyRetryDelayMs(1)).toBe(1200);
    expect(verifyRetryDelayMs(2)).toBe(2400);
    expect(verifyRetryDelayMs(10)).toBe(6000);
  });
});
