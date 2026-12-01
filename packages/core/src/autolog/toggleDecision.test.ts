import { describe, expect, it } from "vitest";

import { decideAutoLogToggle } from "./toggleDecision";

describe("decideAutoLogToggle", () => {
  it("a repeated 'on' never removes a stored answer", () => {
    expect(decideAutoLogToggle(true, "on")).toBe("keep-on");
  });
  it("'on' without a row inserts", () => {
    expect(decideAutoLogToggle(false, "on")).toBe("insert");
  });
  it("'off' removes an existing row", () => {
    expect(decideAutoLogToggle(true, "off")).toBe("remove");
  });
  it("a repeated 'off' never re-adds", () => {
    expect(decideAutoLogToggle(false, "off")).toBe("keep-off");
  });
  it("without intent the old toggle stays", () => {
    expect(decideAutoLogToggle(true)).toBe("remove");
    expect(decideAutoLogToggle(false)).toBe("insert");
  });
});

import { decideRepeatableTap } from "./toggleDecision";

describe("decideRepeatableTap (food, medication, toilet)", () => {
  it("the same food a second time is a second entry", () => {
    expect(decideRepeatableTap("on", null)).toBe("insert");
    expect(decideRepeatableTap(null, null)).toBe("insert");
  });
  it("a take-back removes only the entry it names", () => {
    expect(decideRepeatableTap("off", "abc")).toBe("remove");
  });
  it("a take-back without its own entry never removes an earlier one", () => {
    expect(decideRepeatableTap("off", null)).toBe("keep-off");
  });
});
