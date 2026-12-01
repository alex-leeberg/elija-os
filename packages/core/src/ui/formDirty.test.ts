import { describe, expect, it } from "vitest";

import { isFormDirty } from "./formDirty";

describe("isFormDirty", () => {
  it("is clean for an untouched form", () => {
    const form = { label: "Anziehen", tags: ["morning"], minutes: 5 };
    expect(isFormDirty(form, { ...form, tags: ["morning"] })).toBe(false);
  });

  it("notices a changed field", () => {
    expect(isFormDirty({ label: "Anziehen" }, { label: "Ausziehen" })).toBe(true);
  });

  it("ignores whitespace-only edits", () => {
    expect(isFormDirty({ label: "Anziehen" }, { label: " Anziehen " })).toBe(false);
  });

  it("ignores tag order", () => {
    expect(isFormDirty({ tags: ["a", "b"] }, { tags: ["b", "a"] })).toBe(false);
  });

  it("notices an added tag", () => {
    expect(isFormDirty({ tags: ["a"] }, { tags: ["a", "b"] })).toBe(true);
  });

  it("treats undefined and null as the same empty value", () => {
    expect(isFormDirty({ notes: undefined }, { notes: null })).toBe(false);
  });

  it("never asks when there is no snapshot", () => {
    expect(isFormDirty(null, { label: "x" })).toBe(false);
  });

  it("compares nested objects by value", () => {
    expect(isFormDirty({ place: { id: "1" } }, { place: { id: "1" } })).toBe(false);
    expect(isFormDirty({ place: { id: "1" } }, { place: { id: "2" } })).toBe(true);
  });
});
