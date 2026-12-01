import { describe, expect, it } from "vitest";

import {
  availableConceptScopeActions,
  isShareableScope,
  planPropagation,
  propagatableFields,
  resolveConceptScopeStatus,
  resolveEnergyForConcept,
} from "./conceptScope";

describe("resolveConceptScopeStatus", () => {
  it("is private for a family-only concept", () => {
    expect(resolveConceptScopeStatus({ isCanonical: false })).toBe("private");
  });

  it("is standard for canonical, non-retired", () => {
    expect(resolveConceptScopeStatus({ isCanonical: true, retiredAt: null })).toBe("standard");
  });

  it("reports a pending promotion", () => {
    expect(
      resolveConceptScopeStatus({ isCanonical: false, openRequestKind: "promote" }),
    ).toBe("pending_promote");
  });

  it("reports a pending retirement on a standard concept", () => {
    expect(
      resolveConceptScopeStatus({ isCanonical: true, openRequestKind: "retire" }),
    ).toBe("pending_retire");
  });

  it("retirement wins over canonical and over an open request", () => {
    expect(
      resolveConceptScopeStatus({
        isCanonical: true,
        retiredAt: "2026-01-01T00:00:00Z",
        openRequestKind: "promote",
      }),
    ).toBe("retired");
  });
});

describe("availableConceptScopeActions", () => {
  it("gives members nothing", () => {
    expect(availableConceptScopeActions("private", "member")).toEqual([]);
    expect(availableConceptScopeActions("standard", "member")).toEqual([]);
  });

  it("lets the founder write the vocabulary directly", () => {
    expect(availableConceptScopeActions("private", "founder")).toEqual(["make_standard"]);
    expect(availableConceptScopeActions("retired", "founder")).toEqual(["make_standard"]);
    expect(availableConceptScopeActions("pending_promote", "founder")).toEqual(["make_standard"]);
    expect(availableConceptScopeActions("standard", "founder")).toEqual(["make_private"]);
    expect(availableConceptScopeActions("pending_retire", "founder")).toEqual(["make_private"]);
  });

  it("limits family admins to the proposal flow", () => {
    expect(availableConceptScopeActions("private", "family_admin")).toEqual(["propose_standard"]);
    expect(availableConceptScopeActions("pending_promote", "family_admin")).toEqual([
      "withdraw_proposal",
    ]);
    expect(availableConceptScopeActions("standard", "family_admin")).toEqual([]);
  });

  it("lets only the origin family ask for its standard concept back", () => {
    expect(availableConceptScopeActions("standard", "family_admin", { isOrigin: true })).toEqual([
      "request_retire",
    ]);
    expect(availableConceptScopeActions("standard", "family_admin", { isOrigin: false })).toEqual(
      [],
    );
  });

  it("offers withdrawal while a retirement request is open", () => {
    expect(
      availableConceptScopeActions("pending_retire", "family_admin", { isOrigin: true }),
    ).toEqual(["withdraw_proposal"]);
  });
});

describe("isShareableScope", () => {
  it("shares standard concepts and keeps sharing while retirement is only requested", () => {
    expect(isShareableScope({ isCanonical: true })).toBe(true);
    expect(isShareableScope({ isCanonical: true, openRequestKind: "retire" })).toBe(true);
  });

  it("never shares private or retired concepts", () => {
    expect(isShareableScope({ isCanonical: false })).toBe(false);
    expect(isShareableScope({ isCanonical: true, retiredAt: "2026-01-01" })).toBe(false);
  });
});

describe("propagatableFields", () => {
  it("keeps fields the tenant never touched", () => {
    expect(propagatableFields({})).toEqual([
      "label",
      "activity_prompt",
      "tags",
      "child_choice_mode",
    ]);
  });

  it("drops locally owned fields", () => {
    expect(
      propagatableFields({ label: true, tags: true, child_choice_mode: true }),
    ).toEqual(["activity_prompt"]);
  });

  it("tolerates a missing override record", () => {
    expect(propagatableFields(null)).toEqual([
      "label",
      "activity_prompt",
      "tags",
      "child_choice_mode",
    ]);
  });
});

describe("planPropagation", () => {
  it("targets only rows with at least one free field", () => {
    const { targets, outcome } = planPropagation([
      { fieldOverrides: {} },
      {
        fieldOverrides: {
          label: true,
          activity_prompt: true,
          tags: true,
          child_choice_mode: true,
        },
      },
      { fieldOverrides: { label: true } },
    ]);
    expect(targets).toEqual([0, 2]);
    expect(outcome).toEqual({ updated: 2, skipped: 1 });
  });

  it("honours a narrowed field request", () => {
    const { targets } = planPropagation([{ fieldOverrides: { label: true } }], ["label"]);
    expect(targets).toEqual([]);
  });
});

describe("resolveEnergyForConcept", () => {
  const standard = { energyImpact: "drain" as const, energyDelta: -2 };

  it("uses the standard suggestion when the family has no rating", () => {
    expect(
      resolveEnergyForConcept({ energyImpact: null, energyDelta: null }, standard),
    ).toEqual(standard);
  });

  it("never overwrites an explicit family override", () => {
    const family = { energyImpact: "charge" as const, energyDelta: 3 };
    expect(resolveEnergyForConcept(family, standard, { energy: true })).toEqual(family);
  });

  it("keeps a family value even without an override flag", () => {
    const family = { energyImpact: null, energyDelta: 1 };
    expect(resolveEnergyForConcept(family, standard)).toEqual(family);
  });

  it("falls back to the family shape when no standard exists", () => {
    const family = { energyImpact: null, energyDelta: null };
    expect(resolveEnergyForConcept(family, null)).toEqual(family);
  });
});
