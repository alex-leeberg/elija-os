import { describe, expect, it } from "vitest";
import {
  classifyVerifyFailure,
  isBackendSaturationFailure,
} from "./verifyFailure";

describe("verifyFailure — saturation vs rejection", () => {
  it("treats a rejected token as a real sign-out, never as saturation", () => {
    const err = new Error("unauthorized-admin-email");
    expect(classifyVerifyFailure(err)).toBe("rejected");
    expect(isBackendSaturationFailure(err)).toBe(false);
  });

  it("classifies database saturation noise as transient saturation", () => {
    for (const message of [
      "Could not query the database for the schema cache. Retrying.",
      "PGRST002",
      "canceling statement due to statement timeout",
      "context deadline exceeded",
      "Too many dynamic workers",
      "502 Bad Gateway",
    ]) {
      const err = new Error(message);
      expect(classifyVerifyFailure(err), message).toBe("transient");
      expect(isBackendSaturationFailure(err), message).toBe(true);
    }
  });

  it("keeps plain network flakiness out of the saturation copy", () => {
    const err = new Error("Failed to fetch");
    expect(classifyVerifyFailure(err)).toBe("transient");
    expect(isBackendSaturationFailure(err)).toBe(false);
  });
});
