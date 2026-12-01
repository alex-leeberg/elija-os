import { beforeEach, describe, expect, it } from "vitest";
import { readDeviceCopy, storeDeviceCopy } from "./deviceCopy";

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
  };
});

describe("deviceCopy", () => {
  it("returns the stored value for the same family", () => {
    storeDeviceCopy("promises", "fam-1", [{ id: "a" }]);
    expect(readDeviceCopy("promises", "fam-1")).toEqual([{ id: "a" }]);
  });
  it("never hands one family's copy to another", () => {
    storeDeviceCopy("promises", "fam-1", [{ id: "a" }]);
    expect(readDeviceCopy("promises", "fam-2")).toBeNull();
  });
});
