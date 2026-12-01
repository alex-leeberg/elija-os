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
  | "day_template_blocks"
  | "planned_days"
  | "planned_day_items"
  | "locations"
  | "family_tag_settings"
  | "talk_symbol_assets"
  | "talk_phrase_wordings"
  | "talk_slot_prefs"
  | "talk_custom_phrases"
  | "voice_clips";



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
      // Tide configuration is a property of the reusable activity, not a day
      // observation. The public demo must inherit the curated Master levels;
      // otherwise every reset silently marks all activities as unreviewed.
      "demand_level",
      "demand_needs_review",
      "energy_delta",
      "energy_step_v2",
      "afterglow_tendency",
      "energy_model_v2_needs_review",
      // Two-axis inputs: without them the trigger re-derives and the demo
      // would drift from the curated Master answers.
      "start_feel",
      "after_battery",
      "afterglow_override",
      "two_axis_review_reason",
      "energy_impact",
      "hyperfocus_risk",
      "parent_concept_id",
      "step_position",
      "micro_steps_mode",
      "micro_step_seconds",
      "micro_steps_hands_off",
      // Child choice + Flow marks are curated per activity: without them the
      // visitor demo's Flow screen was empty (0 of 8 Master marks copied).
      "child_choice_mode",
      "child_choice_released",
      "flow_choice_released",
      "focus_icon",
      "is_bedtime",
      // The recorded audio travels with the clone, so its badge must too:
      // without these two the copy loses `voice_label`, the DB trigger sees
      // label <> voice_label and stamps every activity "missing" — the demo
      // then begged for a recording it already had.
      "voice_state",
      "priority",
      "requires_transition_support",
      "tags",
      "location",
      "created_at",
      "updated_at",
    ],
    scrubbed: ["label", "activity_prompt", "behavior_notes", "voice_label"],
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
      "metadata",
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
  // The published demo day itself. Only structural columns travel: no
  // notes, no ai_rationale, no metadata, no completion/actor columns.
  planned_days: {
    passthrough: ["id", "plan_date", "day_type"],
    scrubbed: [],
  },
  planned_day_items: {
    passthrough: [
      "id",
      "planned_day_id",
      "activity_concept_id",
      "concept_key",
      "position",
      "day_segment",
      "start_time",
      "start_time_is_fixed",
      "end_time",
      "min_duration_seconds",
      "estimated_duration_minutes",
      "cognitive_load",
      "parent_item_id",
      "is_routine",
      "routine_color",
      "symbol",
    ],
    // `label` is the only freeform string that travels; everything else
    // (ai_rationale, deletion_reason, metadata) is intentionally absent.
    scrubbed: ["label"],
  },
  // Room configuration: the editor's room chips are empty without it, and a
  // room label is plain configuration (no PHI).
  locations: {
    passthrough: ["id", "zone", "short_code", "sort_order", "created_at", "updated_at"],
    scrubbed: ["label"],
  },
  // Category symbols / covers so the demo shows real icons instead of squares.
  family_tag_settings: {
    passthrough: ["id", "lucide_icon", "cover_symbol_asset_id", "created_at", "updated_at"],
    scrubbed: ["tag_name"],
  },
  // Family-specific Talker pictures. Global Founder standards are deliberately
  // excluded by the family-scoped loader and remain shared live.
  talk_symbol_assets: {
    passthrough: ["id", "symbol_key", "storage_path", "created_at", "updated_at"],
    scrubbed: ["alt_text"],
  },
  // The family's own formulation of a talker sentence. Global standards stay
  // shared live, exactly like the standard pictures. The wording travels
  // unchanged: a recording belongs to its text, so a scrubbed sentence would
  // leave the demo silent.
  talk_phrase_wordings: {
    passthrough: ["id", "phrase_id", "locale", "text", "is_active", "created_at", "updated_at"],
    scrubbed: [],
  },
  // Which places the child sees right now, and in what order. Hiding is a
  // family wish, never a deletion, so it travels with the demo unchanged.
  talk_slot_prefs: {
    passthrough: ["id", "slot_key", "is_hidden", "sort_index", "compact_tiles", "night_available", "energy_points", "created_at", "updated_at"],
    scrubbed: [],
  },
  // The family's own talker sentences inside an existing area.
  talk_custom_phrases: {
    passthrough: ["id", "area_id", "phrase_key", "created_at", "updated_at"],
    scrubbed: [],
  },




  // Recorded bear/child voices. Without them the demo tenant keeps clips that
  // point at concept ids the reset just replaced, so every activity fell silent.
  voice_clips: {
    passthrough: [
      "id",
      "phrase_key",
      "locale",
      "speaker",
      "voice_id",
      "storage_path",
      "concept_id",
      "created_at",
    ],
    scrubbed: ["spoken_text"],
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
  "planned_days",
  "planned_day_items",
  "locations",
  "family_tag_settings",
  "talk_symbol_assets",
  "talk_phrase_wordings",
  "talk_slot_prefs",
  "talk_custom_phrases",


  "voice_clips",
] as const;

/**
 * Reverse dependency order — children before parents.
 *
 * DERIVED, never hand-kept. A second, manually maintained wipe list is exactly
 * what froze the public demo for 32 hours: `locations` / `family_tag_settings`
 * were added to the clone order but forgotten in the wipe list, so every reset
 * re-inserted rows that were still there and died on a unique index.
 */
export const SNAPSHOT_WIPE_ORDER: readonly SnapshotTable[] = [
  ...SNAPSHOT_TABLE_ORDER,
].reverse();

/** Tables scoped to a single published plan date rather than the whole tenant. */
export const PLAN_SNAPSHOT_TABLES: readonly SnapshotTable[] = [
  "planned_days",
  "planned_day_items",
] as const;

/** Current on-disk shape version. Bump when adding tables / columns. */
// Adding optional allowlisted columns is backward compatible: old version-2
// bundles simply omit them, while newly exported bundles preserve them.
export const SNAPSHOT_SCHEMA_VERSION = 2 as const;

/* ------------------------------------------------------------------ *
 * Declarative FK graph (Phase 1 — relational integrity)
 *
 * The exporter filters every table INDEPENDENTLY (soft-delete flag, plan
 * date, family scope). That makes orphans structurally possible: a
 * non-deleted `symbol_assets` row can point at a soft-deleted
 * `activity_concepts` row, survive the filter, and then explode on insert
 * because `activity_concept_id` is NOT NULL in the demo tenant.
 *
 * This graph makes parent/child relationships explicit so the exporter can
 * prune orphans transitively BEFORE anything is written.
 * ------------------------------------------------------------------ */

export type SnapshotFkRef = {
  /** Column on the child table. */
  column: string;
  /** Table the column points at. */
  parent: SnapshotTable;
  /**
   * `true`  → the DB column is NOT NULL; an unresolvable value means the
   *            whole row must be dropped.
   * `false` → the column is nullable; an unresolvable value is nulled.
   */
  required: boolean;
};

export const SNAPSHOT_FK_GRAPH: Readonly<
  Partial<Record<SnapshotTable, readonly SnapshotFkRef[]>>
> = Object.freeze({
  symbol_assets: [
    { column: "symbol_set_id", parent: "symbol_sets", required: true },
    { column: "activity_concept_id", parent: "activity_concepts", required: true },
  ],
  activity_concepts: [
    { column: "parent_concept_id", parent: "activity_concepts", required: false },
  ],
  day_template_blocks: [
    { column: "template_id", parent: "day_templates", required: true },
    { column: "activity_concept_id", parent: "activity_concepts", required: false },
  ],
  saved_routine_items: [
    { column: "saved_routine_id", parent: "saved_routines", required: true },
  ],
  family_tag_settings: [
    { column: "cover_symbol_asset_id", parent: "symbol_assets", required: false },
  ],
  voice_clips: [{ column: "concept_id", parent: "activity_concepts", required: false }],
  planned_day_items: [
    { column: "planned_day_id", parent: "planned_days", required: true },
    { column: "activity_concept_id", parent: "activity_concepts", required: false },
    { column: "parent_item_id", parent: "planned_day_items", required: false },
  ],
});

/**
 * Every snapshot table carries a NOT NULL `family_id` in the demo tenant.
 * The provisioner stamps it from this list rather than from a hand-kept
 * exception (the old `table !== "saved_routine_items"` check is exactly
 * what produced the null-family_id insert failure).
 */
export const SNAPSHOT_FAMILY_SCOPED_TABLES: readonly SnapshotTable[] =
  SNAPSHOT_TABLE_ORDER;
