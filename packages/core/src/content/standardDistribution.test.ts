import { describe, expect, it } from "vitest";

import {
  planStandardDistribution,
  selectDistributionTargets,
  type DistributableConcept,
} from "./standardDistribution";

const concept = (
  id: string,
  key: string,
  extra: Partial<DistributableConcept> = {},
): DistributableConcept => ({ id, concept_key: key, ...extra });

const canonical = (...keys: string[]) => new Set(keys);

describe("planStandardDistribution", () => {
  it("inserts a new standard activity the family does not have yet", () => {
    const plan = planStandardDistribution({
      source: [concept("1", "brush_teeth"), concept("2", "eat_lunch")],
      target: [{ concept_key: "brush_teeth" }],
      canonicalKeys: canonical("brush_teeth", "eat_lunch"),
      retiredKeys: new Set(),
    });
    expect(plan.insert.map((c) => c.concept_key)).toEqual(["eat_lunch"]);
  });

  it("never touches rows the family already has", () => {
    const plan = planStandardDistribution({
      source: [concept("1", "brush_teeth", { label: "Zähne putzen" })],
      target: [{ concept_key: "brush_teeth" }],
      canonicalKeys: canonical("brush_teeth"),
      retiredKeys: new Set(),
    });
    expect(plan.insert).toEqual([]);
  });

  it("leaves founder-local and retired keys behind", () => {
    const plan = planStandardDistribution({
      source: [concept("1", "founder_experiment"), concept("2", "old_standard")],
      target: [],
      canonicalKeys: canonical("old_standard"),
      retiredKeys: canonical("old_standard"),
    });
    expect(plan.insert).toEqual([]);
  });

  it("respects a deletion the family made on purpose", () => {
    const plan = planStandardDistribution({
      source: [concept("1", "eat_lunch")],
      target: [{ concept_key: "eat_lunch", is_deleted: true }],
      canonicalKeys: canonical("eat_lunch"),
      retiredKeys: new Set(),
    });
    expect(plan.insert).toEqual([]);
    expect(plan.respectedDeletionKeys).toEqual(["eat_lunch"]);
  });

  it("carries micro-steps with their parent, parent first and in step order", () => {
    const plan = planStandardDistribution({
      source: [
        concept("p", "brush_teeth"),
        concept("s2", "rinse", { parent_concept_id: "p", step_position: 2 }),
        concept("s1", "paste_on_brush", { parent_concept_id: "p", step_position: 1 }),
      ],
      target: [],
      canonicalKeys: canonical("brush_teeth"),
      retiredKeys: new Set(),
    });
    expect(plan.insert.map((c) => c.concept_key)).toEqual([
      "brush_teeth",
      "paste_on_brush",
      "rinse",
    ]);
  });

  it("adds new micro-steps to a parent the family already has", () => {
    const plan = planStandardDistribution({
      source: [
        concept("p", "brush_teeth"),
        concept("s1", "rinse", { parent_concept_id: "p", step_position: 1 }),
      ],
      target: [{ concept_key: "brush_teeth" }],
      canonicalKeys: canonical("brush_teeth"),
      retiredKeys: new Set(),
    });
    expect(plan.insert.map((c) => c.concept_key)).toEqual(["rinse"]);
  });

  it("skips a step whose parent is not standard", () => {
    const plan = planStandardDistribution({
      source: [
        concept("p", "founder_only"),
        concept("s1", "step_of_local", { parent_concept_id: "p" }),
      ],
      target: [],
      canonicalKeys: canonical(),
      retiredKeys: new Set(),
    });
    expect(plan.insert).toEqual([]);
    expect(plan.skippedOrphanKeys).toEqual(["step_of_local"]);
  });

  it("skips a step whose parent the family deleted", () => {
    const plan = planStandardDistribution({
      source: [
        concept("p", "brush_teeth"),
        concept("s1", "rinse", { parent_concept_id: "p" }),
      ],
      target: [{ concept_key: "brush_teeth", is_deleted: true }],
      canonicalKeys: canonical("brush_teeth"),
      retiredKeys: new Set(),
    });
    expect(plan.insert).toEqual([]);
    expect(plan.skippedOrphanKeys).toEqual(["rinse"]);
  });

  it("ignores deleted founder rows", () => {
    const plan = planStandardDistribution({
      source: [concept("1", "eat_lunch", { is_deleted: true })],
      target: [],
      canonicalKeys: canonical("eat_lunch"),
      retiredKeys: new Set(),
    });
    expect(plan.insert).toEqual([]);
  });

  it("is idempotent: a second run over its own result inserts nothing", () => {
    const source = [
      concept("p", "brush_teeth"),
      concept("s1", "rinse", { parent_concept_id: "p", step_position: 1 }),
    ];
    const first = planStandardDistribution({
      source,
      target: [],
      canonicalKeys: canonical("brush_teeth"),
      retiredKeys: new Set(),
    });
    const second = planStandardDistribution({
      source,
      target: first.insert.map((c) => ({ concept_key: c.concept_key })),
      canonicalKeys: canonical("brush_teeth"),
      retiredKeys: new Set(),
    });
    expect(second.insert).toEqual([]);
  });
});

describe("selectDistributionTargets", () => {
  it("drops the source, demo and template tenants", () => {
    expect(
      selectDistributionTargets({
        operationalFamilyIds: ["a", "b", "c", "b"],
        excludeFamilyIds: ["b"],
        provisionedFamilyIds: ["a", "c"],
      }).targets,
    ).toEqual(["a", "c"]);
  });

  it("leaves an empty, never-provisioned tenant alone", () => {
    const result = selectDistributionTargets({
      operationalFamilyIds: ["paid", "fresh-signup"],
      excludeFamilyIds: [],
      provisionedFamilyIds: ["paid"],
    });
    expect(result.targets).toEqual(["paid"]);
    expect(result.skippedUnprovisioned).toEqual(["fresh-signup"]);
  });

  it("never counts an excluded tenant as skipped", () => {
    const result = selectDistributionTargets({
      operationalFamilyIds: ["demo", "paid"],
      excludeFamilyIds: ["demo"],
      provisionedFamilyIds: ["paid"],
    });
    expect(result.targets).toEqual(["paid"]);
    expect(result.skippedUnprovisioned).toEqual([]);
  });
});
