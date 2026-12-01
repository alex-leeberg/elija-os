import { describe, expect, it } from "vitest";

import { shouldSeedDraft } from "./drawerDraft";

describe("shouldSeedDraft", () => {
  it("seeds on the closed → open transition", () => {
    expect(shouldSeedDraft(false, true)).toBe(true);
  });

  it("never re-seeds while the drawer stays open", () => {
    expect(shouldSeedDraft(true, true)).toBe(false);
  });

  it("does not seed while closed or on close", () => {
    expect(shouldSeedDraft(false, false)).toBe(false);
    expect(shouldSeedDraft(true, false)).toBe(false);
  });
});
