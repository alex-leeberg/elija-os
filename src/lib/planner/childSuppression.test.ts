import { describe, it, expect } from "vitest";
import {
  collectSuppressionMapByParentConceptKey,
  isChildConceptSuppressed,
  mergeSuppressedChildConceptKey,
  readSuppressedChildConceptKeys,
} from "./childSuppression";

describe("childSuppression", () => {
  describe("readSuppressedChildConceptKeys", () => {
    it("returns [] for null/undefined/missing", () => {
      expect(readSuppressedChildConceptKeys(null)).toEqual([]);
      expect(readSuppressedChildConceptKeys(undefined)).toEqual([]);
      expect(readSuppressedChildConceptKeys({})).toEqual([]);
    });

    it("filters non-string and empty entries", () => {
      const meta = {
        suppressed_child_concept_keys: ["brush_teeth", "", "  ", 42, null, "wash_face"],
      } as unknown as Record<string, unknown>;
      expect(readSuppressedChildConceptKeys(meta)).toEqual([
        "brush_teeth",
        "wash_face",
      ]);
    });
  });

  describe("mergeSuppressedChildConceptKey", () => {
    it("adds first entry to empty metadata", () => {
      const out = mergeSuppressedChildConceptKey(null, "brush_teeth");
      expect(out.suppressed_child_concept_keys).toEqual(["brush_teeth"]);
    });

    it("is idempotent (no duplicates) and sorted", () => {
      const a = mergeSuppressedChildConceptKey({}, "wash_face");
      const b = mergeSuppressedChildConceptKey(a, "brush_teeth");
      const c = mergeSuppressedChildConceptKey(b, "brush_teeth");
      expect(c.suppressed_child_concept_keys).toEqual([
        "brush_teeth",
        "wash_face",
      ]);
    });

    it("preserves other metadata keys and does not mutate input", () => {
      const original = { symbol: "🪥", is_locked: true };
      const out = mergeSuppressedChildConceptKey(original, "brush_teeth");
      expect(out.symbol).toBe("🪥");
      expect(out.is_locked).toBe(true);
      // input not mutated
      expect(
        (original as Record<string, unknown>).suppressed_child_concept_keys,
      ).toBeUndefined();
    });

    it("trims whitespace", () => {
      const out = mergeSuppressedChildConceptKey(null, "  brush_teeth  ");
      expect(out.suppressed_child_concept_keys).toEqual(["brush_teeth"]);
    });
  });

  describe("collectSuppressionMapByParentConceptKey", () => {
    it("only includes routine parents with non-empty lists", () => {
      const rows = [
        {
          concept_key: "morning_routine",
          is_routine: true,
          parent_item_id: null,
          metadata: { suppressed_child_concept_keys: ["brush_teeth"] },
        },
        {
          concept_key: "lunch",
          is_routine: false, // not a routine → skip
          parent_item_id: null,
          metadata: { suppressed_child_concept_keys: ["something"] },
        },
        {
          concept_key: "evening_routine",
          is_routine: true,
          parent_item_id: null,
          metadata: { suppressed_child_concept_keys: [] }, // empty → skip
        },
        {
          concept_key: "brush_teeth",
          is_routine: false,
          parent_item_id: "parent-id", // child → skip
          metadata: null,
        },
      ];
      const map = collectSuppressionMapByParentConceptKey(rows);
      expect(map.size).toBe(1);
      expect(map.get("morning_routine")).toEqual(["brush_teeth"]);
    });

    it("merges across duplicate parent rows", () => {
      const rows = [
        {
          concept_key: "morning_routine",
          is_routine: true,
          parent_item_id: null,
          metadata: { suppressed_child_concept_keys: ["brush_teeth"] },
        },
        {
          concept_key: "morning_routine",
          is_routine: true,
          parent_item_id: null,
          metadata: { suppressed_child_concept_keys: ["wash_face"] },
        },
      ];
      const map = collectSuppressionMapByParentConceptKey(rows);
      expect(map.get("morning_routine")).toEqual(["brush_teeth", "wash_face"]);
    });
  });

  describe("isChildConceptSuppressed", () => {
    const map = new Map<string, string[]>([
      ["morning_routine", ["brush_teeth", "wash_face"]],
    ]);

    it("returns true when child is in the parent's list", () => {
      expect(isChildConceptSuppressed("morning_routine", "brush_teeth", map))
        .toBe(true);
    });

    it("returns false for unrelated parent", () => {
      expect(isChildConceptSuppressed("evening_routine", "brush_teeth", map))
        .toBe(false);
    });

    it("returns false for null inputs", () => {
      expect(isChildConceptSuppressed(null, "brush_teeth", map)).toBe(false);
      expect(isChildConceptSuppressed("morning_routine", null, map)).toBe(false);
    });
  });
});
