import { describe, expect, it } from "vitest";

import { partitionPurgeablePaths } from "./gdprRetention";

describe("partitionPurgeablePaths", () => {
  it("keeps objects still referenced by another tenant's forked asset row", () => {
    const result = partitionPurgeablePaths(
      ["fam-a/symbols/set/one.webp", "fam-a/symbols/set/two.webp"],
      ["fam-a/symbols/set/two.webp"],
    );
    expect(result.purge).toEqual(["fam-a/symbols/set/one.webp"]);
    expect(result.retained).toEqual(["fam-a/symbols/set/two.webp"]);
  });

  it("purges everything when nothing is shared", () => {
    const result = partitionPurgeablePaths(["a", "b"], []);
    expect(result.purge).toEqual(["a", "b"]);
    expect(result.retained).toEqual([]);
  });

  it("retains everything when every object is forked elsewhere", () => {
    const result = partitionPurgeablePaths(["a", "b"], ["b", "a"]);
    expect(result.purge).toEqual([]);
    expect(result.retained).toEqual(["a", "b"]);
  });
});
