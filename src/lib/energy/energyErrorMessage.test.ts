import { describe, expect, it } from "vitest";

import { energyErrorDetail, energyErrorReason } from "./energyErrorMessage";

describe("energyErrorReason", () => {
  it("names a missing session", () => {
    expect(energyErrorReason(new Error("energy-start-no-session"))).toBe("noSession");
    expect(energyErrorReason("Unauthorized")).toBe("noSession");
  });

  it("names a missing day", () => {
    expect(energyErrorReason(new Error("no-day-for-date"))).toBe("noDay");
  });

  it("names a locked demo", () => {
    expect(energyErrorReason(new Error("demo sandbox is read-only"))).toBe("demoLocked");
  });

  it("names a network failure", () => {
    expect(energyErrorReason(new Error("Failed to fetch"))).toBe("offline");
  });

  it("falls back to unknown and keeps the raw text", () => {
    const err = new Error("weird pg error 42501");
    expect(energyErrorReason(err)).toBe("unknown");
    expect(energyErrorDetail(err)).toBe("weird pg error 42501");
  });

  it("hides the raw text once a cause is known", () => {
    expect(energyErrorDetail(new Error("energy-start-no-session"))).toBeNull();
  });
});
