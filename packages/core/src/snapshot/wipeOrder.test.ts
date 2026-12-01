import { describe, expect, it } from "vitest";

import {
  SNAPSHOT_FK_GRAPH,
  SNAPSHOT_TABLE_ORDER,
  SNAPSHOT_WIPE_ORDER,
  type SnapshotTable,
} from "./manifest";

/**
 * Regression guard for the bug that froze the public demo for 32 hours:
 * `locations` / `family_tag_settings` were added to the clone order but not to
 * the (then hand-kept) wipe list, so every reset re-inserted rows that were
 * still present and died on a unique index.
 */
describe("SNAPSHOT_WIPE_ORDER", () => {
  it("covers every clonable table exactly once", () => {
    expect([...SNAPSHOT_WIPE_ORDER].sort()).toEqual([...SNAPSHOT_TABLE_ORDER].sort());
    expect(new Set(SNAPSHOT_WIPE_ORDER).size).toBe(SNAPSHOT_WIPE_ORDER.length);
  });

  it("deletes children before their parents", () => {
    const position = new Map<SnapshotTable, number>(
      SNAPSHOT_WIPE_ORDER.map((table, index) => [table, index]),
    );
    for (const [child, refs] of Object.entries(SNAPSHOT_FK_GRAPH)) {
      for (const ref of refs ?? []) {
        if (ref.parent === child) continue; // self-reference
        expect(position.get(child as SnapshotTable)!).toBeLessThan(
          position.get(ref.parent)!,
        );
      }
    }
  });
});
