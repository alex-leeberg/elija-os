import { describe, expect, it } from "vitest";

import { sortStoreSets } from "./storeOrder";

const set = (name: string, visibility: "official" | "community" | "private", isActive = false) => ({
  name,
  visibility,
  isActive,
});

describe("sortStoreSets", () => {
  it("pins the active set to the very top even when private", () => {
    const sorted = sortStoreSets([
      set("ElijaOS Bären", "official"),
      set("Fotos", "private", true),
      set("Peppa", "community"),
    ]);
    expect(sorted.map((s) => s.name)).toEqual(["Fotos", "ElijaOS Bären", "Peppa"]);
  });

  it("orders official before community before private", () => {
    const sorted = sortStoreSets([
      set("Meine", "private"),
      set("Geteilt", "community"),
      set("Kuratiert", "official"),
    ]);
    expect(sorted.map((s) => s.visibility)).toEqual(["official", "community", "private"]);
  });

  it("sorts by name inside a tier", () => {
    const sorted = sortStoreSets([set("Zebra", "official"), set("apfel", "official")]);
    expect(sorted.map((s) => s.name)).toEqual(["apfel", "Zebra"]);
  });

  it("does not mutate the input", () => {
    const input = [set("B", "private"), set("A", "official")];
    sortStoreSets(input);
    expect(input[0]!.name).toBe("B");
  });
});
