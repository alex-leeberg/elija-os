/**
 * Snapshot allowlist — Layer 1 of the Dual-Track "Snapshot Push"
 * pipeline (private tenant → public demo tenant).
 *
 * Zero-PHI rule: any table NOT in `SNAPSHOT_TABLES` is refused, and any
 * column NOT listed under a table is stripped BEFORE the row reaches
 * the scrubber. This makes the export a positive-list — new columns
 * on existing tables never leak by default.
 *
 * Only routine / symbol / day-template configuration is exportable.
 * Health, sleep, biometric, medical, identity, messaging, audit and
 * caregiver tables are intentionally absent.
 */
export type SnapshotTable =
  | "symbol_sets"
  | "symbol_assets"
  | "activity_concepts"
  | "saved_routines"
  | "saved_routine_items"
  | "day_templates"
  | "day_template_blocks";

export type SnapshotColumnSpec = {
  /** Columns whose value is copied verbatim (uuid, ints, enums, bool). */
  passthrough: readonly string[];
  /** Columns whose value is a freeform string and MUST go through the scrubber. */
  scrubbed: readonly string[];
};

export const SNAPSHOT_TABLES: Readonly<Record<SnapshotTable, SnapshotColumnSpec>> = Object.freeze({
  symbol_sets: {
    passthrough: ["id", "is_system", "created_at", "updated_at"],
    scrubbed: ["name", "description", "license_notes"],
  },
  symbol_assets: {
    passthrough: [
      "id",
      "symbol_set_id",
      "activity_concept_id",
      "storage_path",
      "visual_complexity",
      "created_at",
      "updated_at",
    ],
    scrubbed: ["alt_text"],
  },
  activity_concepts: {
    passthrough: [
      "id",
      "concept_key",
      "category",
      "cognitive_load",
      "cognitive_load_int",
      "color",
      "default_estimated_duration_minutes",
      "default_min_duration_seconds",
      "default_safe_space",
      "energy_impact",
      "hyperfocus_risk",
      "parent_concept_id",
      "priority",
      "requires_transition_support",
      "tags",
      "location",
      "created_at",
      "updated_at",
    ],
    scrubbed: ["label", "activity_prompt", "behavior_notes"],
  },
  saved_routines: {
    passthrough: [
      "id",
      "is_archived",
      "routine_color",
      "symbol",
      "created_at",
      "updated_at",
    ],
    scrubbed: ["name"],
  },
  saved_routine_items: {
    passthrough: [
      "id",
      "saved_routine_id",
      "concept_key",
      "day_segment",
      "estimated_duration_minutes",
      "min_duration_seconds",
      "position",
      "symbol",
      "created_at",
    ],
    scrubbed: ["label"],
  },
  day_templates: {
    passthrough: [
      "id",
      "applies_on_vacation",
      "day_type",
      "default_weekdays",
      "is_active",
      "created_at",
      "updated_at",
    ],
    scrubbed: ["name", "description"],
  },
  day_template_blocks: {
    passthrough: [
      "id",
      "template_id",
      "activity_concept_id",
      "block_kind",
      "end_time",
      "start_time",
      "position",
      "created_at",
      "updated_at",
    ],
    scrubbed: ["title", "notes"],
  },
});

export const SNAPSHOT_TABLE_ORDER: readonly SnapshotTable[] = [
  "symbol_sets",
  "activity_concepts",
  "symbol_assets",
  "day_templates",
  "day_template_blocks",
  "saved_routines",
  "saved_routine_items",
] as const;

/** Current on-disk shape version. Bump when adding tables / columns. */
export const SNAPSHOT_SCHEMA_VERSION = 1 as const;
