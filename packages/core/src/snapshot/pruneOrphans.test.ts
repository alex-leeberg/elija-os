import { describe, expect, it } from "vitest";

import { buildSnapshotBundle, pruneOrphanRows } from "./export";
import { SNAPSHOT_TABLE_ORDER, type SnapshotTable } from "./manifest";

function emptyTables(): Record<SnapshotTable, Array<Record<string, any>>> {
  const out = {} as Record<SnapshotTable, Array<Record<string, any>>>;
  for (const t of SNAPSHOT_TABLE_ORDER) out[t] = [];
  return out;
}

describe("pruneOrphanRows — transitive relational integrity", () => {
  it("drops a symbol asset whose activity concept was filtered out", () => {
    const tables = emptyTables();
    tables.symbol_sets = [{ id: "set-1" }];
    tables.activity_concepts = [{ id: "concept-1" }];
    tables.symbol_assets = [
      { id: "asset-ok", symbol_set_id: "set-1", activity_concept_id: "concept-1" },
      { id: "asset-orphan", symbol_set_id: "set-1", activity_concept_id: "deleted-concept" },
    ];

    const result = pruneOrphanRows(tables);
    expect(result.tables.symbol_assets.map((r) => r.id)).toEqual(["asset-ok"]);
    expect(result.pruned.symbol_assets).toBe(1);
  });

  it("never nulls a required FK — it removes the row instead", () => {
    const tables = emptyTables();
    tables.symbol_sets = [{ id: "set-1" }];
    tables.symbol_assets = [
      { id: "a", symbol_set_id: "set-1", activity_concept_id: null },
    ];

    const result = pruneOrphanRows(tables);
    expect(result.tables.symbol_assets).toHaveLength(0);
  });

  it("nulls an unresolvable OPTIONAL FK rather than dropping the row", () => {
    const tables = emptyTables();
    tables.activity_concepts = [{ id: "c1", parent_concept_id: "gone" }];

    const result = pruneOrphanRows(tables);
    expect(result.tables.activity_concepts).toHaveLength(1);
    expect(result.tables.activity_concepts[0].parent_concept_id).toBeNull();
  });

  it("cascades: a dropped template removes its blocks in the next pass", () => {
    const tables = emptyTables();
    tables.day_template_blocks = [
      { id: "b1", template_id: "template-soft-deleted" },
      { id: "b2", template_id: "template-soft-deleted" },
    ];

    const result = pruneOrphanRows(tables);
    expect(result.tables.day_template_blocks).toHaveLength(0);
    expect(result.pruned.day_template_blocks).toBe(2);
  });

  it("drops routine items whose saved routine is absent", () => {
    const tables = emptyTables();
    tables.saved_routines = [{ id: "r1" }];
    tables.saved_routine_items = [
      { id: "i1", saved_routine_id: "r1" },
      { id: "i2", saved_routine_id: "r-deleted" },
    ];

    const result = pruneOrphanRows(tables);
    expect(result.tables.saved_routine_items.map((r) => r.id)).toEqual(["i1"]);
    expect(result.pruned.saved_routine_items).toBe(1);
  });

  it("keeps plan items but nulls a concept reference that did not travel", () => {
    const tables = emptyTables();
    tables.planned_days = [{ id: "d1" }];
    tables.planned_day_items = [
      { id: "p1", planned_day_id: "d1", activity_concept_id: "gone" },
      { id: "p2", planned_day_id: "missing-day" },
    ];

    const result = pruneOrphanRows(tables);
    expect(result.tables.planned_day_items.map((r) => r.id)).toEqual(["p1"]);
    expect(result.tables.planned_day_items[0].activity_concept_id).toBeNull();
  });
});

describe("buildSnapshotBundle — preview reflects pruning", () => {
  it("reports pruned rows so the drawer cannot promise rows that will not insert", () => {
    const { bundle, preview } = buildSnapshotBundle({
      symbol_sets: [{ id: "set-1", name: "Set" }],
      symbol_assets: [
        {
          id: "asset-orphan",
          symbol_set_id: "set-1",
          activity_concept_id: "deleted",
          storage_path: "x/y.png",
          alt_text: "icon",
        },
      ],
    });

    expect(bundle.tables.symbol_assets).toHaveLength(0);
    expect(preview.tables.symbol_assets).toEqual({ rowCount: 0, prunedRows: 1 });
    expect(preview.totalPrunedRows).toBe(1);
  });
});
