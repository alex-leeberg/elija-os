import { describe, expect, it } from "vitest";
import { buildSnapshotBundle } from "./export";
import { importSnapshotBundle } from "./import";

describe("cloned activity focus configuration", () => {
  it("preserves the Master's book icon through export and import", () => {
    const { bundle } = buildSnapshotBundle({ activity_concepts: [{ id: "school", concept_key: "schule", label: "Schule", focus_icon: "book" }] });
    expect(importSnapshotBundle(bundle, { endsOn: "2026-11-16" }).bundle.tables.activity_concepts[0]?.focus_icon).toBe("book");
  });
  it("preserves the bedtime mark through export and import", () => {
    const { bundle } = buildSnapshotBundle({ activity_concepts: [{ id: "bed", concept_key: "schlafen", label: "Schlafen", is_bedtime: true }] });
    expect(importSnapshotBundle(bundle, { endsOn: "2026-11-16" }).bundle.tables.activity_concepts[0]?.is_bedtime).toBe(true);
  });
});