import { describe, expect, it } from "vitest";
import { brainRegionToColumn, normalizeBrainColumns, normalizeScienceTopics } from "./brainTaxonomy";

describe("brain taxonomy", () => {
  it("normalizes science topics into the product order", () => {
    expect(normalizeScienceTopics(["practice", "body", "unknown", "brain", "body"])).toEqual([
      "body",
      "brain",
      "practice",
    ]);
  });

  it("uses one stable mapping for Brain Board and overview", () => {
    expect(brainRegionToColumn("Frontal Lobe")).toBe("executive");
    expect(brainRegionToColumn("Thalamus")).toBe("interaction");
    expect(brainRegionToColumn("Working Memory")).toBe("memory");
    expect(brainRegionToColumn("System")).toBe("infra");
    expect(normalizeBrainColumns(["System", "Working Memory", "Frontal Lobe", "Thalamus"])).toEqual([
      "executive",
      "interaction",
      "memory",
      "infra",
    ]);
  });
});