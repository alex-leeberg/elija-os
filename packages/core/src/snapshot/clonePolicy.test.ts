import { describe, expect, it } from "vitest";

import { SNAPSHOT_TABLE_ORDER, SNAPSHOT_TABLES } from "./manifest";
import { CLONE_FORBIDDEN_TABLES, findForbiddenCloneTables, isCloneForbiddenTable } from "./clonePolicy";

describe("clonePolicy", () => {
  it("REGRESSION: the tenant clone plan never touches a forbidden table", () => {
    expect(findForbiddenCloneTables([...SNAPSHOT_TABLE_ORDER])).toEqual([]);
  });

  it("blocks founder integration state (calendar / Drive / connector credentials)", () => {
    for (const table of [
      "family_settings",
      "drive_ingest_log",
      "app_user_connections",
      "agent_runtime_config",
    ]) {
      expect(isCloneForbiddenTable(table)).toBe(true);
    }
  });

  it("blocks identity, billing, and medical history", () => {
    for (const table of ["user_roles", "billing_customers", "health_observations", "child_profiles"]) {
      expect(isCloneForbiddenTable(table)).toBe(true);
    }
  });

  it("still allows the blueprint tables", () => {
    for (const table of ["activity_concepts", "day_templates", "planned_days", "planned_day_items"]) {
      expect(isCloneForbiddenTable(table)).toBe(false);
    }
  });

  it("keeps curated historical and v2 energy values in every cloned demo activity", () => {
    expect(SNAPSHOT_TABLES.activity_concepts.passthrough).toEqual(
      expect.arrayContaining([
        "demand_level",
        "demand_needs_review",
        "energy_delta",
        "energy_step_v2",
        "afterglow_tendency",
        "energy_model_v2_needs_review",
        "start_feel",
        "after_battery",
        "afterglow_override",
      ]),
    );
  });

  it("carries the child choice and Flow marks into every cloned demo activity", () => {
    expect(SNAPSHOT_TABLES.activity_concepts.passthrough).toEqual(
      expect.arrayContaining(["child_choice_mode", "child_choice_released", "flow_choice_released"]),
    );
  });

  it("reports every offender, not just the first", () => {
    expect(findForbiddenCloneTables(["activity_concepts", "profiles", "wallet_ledger"])).toEqual([
      "profiles",
      "wallet_ledger",
    ]);
  });

  it("has no duplicate entries", () => {
    expect(new Set(CLONE_FORBIDDEN_TABLES).size).toBe(CLONE_FORBIDDEN_TABLES.length);
  });
});
