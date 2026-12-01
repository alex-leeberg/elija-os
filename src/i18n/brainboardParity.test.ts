import { describe, expect, it } from "vitest";

import de from "./resources/de/brainboard.json";
import en from "./resources/en/brainboard.json";

function leafKeys(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    leafKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe("Brainboard locale parity", () => {
  it("keeps German and English keys aligned", () => {
    expect(leafKeys(de).sort()).toEqual(leafKeys(en).sort());
  });
});