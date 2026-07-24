import { describe, expect, it } from "vitest";

import {
  _DEFAULT_STRATEGY,
  _STRATEGY,
  resolveStrategy,
  type Strategy,
} from "./backupStrategy";

describe("resolveStrategy", () => {
  it("returns default keyset-on-id for arbitrary tables", () => {
    const s = resolveStrategy("agent_rca_attempts");
    expect(s).toEqual({ kind: "keyset", column: "id" });
  });

  it("returns the same default identity for unknown tables", () => {
    expect(resolveStrategy("totally_made_up_table_xyz")).toEqual(_DEFAULT_STRATEGY);
  });

  it("skips derived health rollup tables with a reason", () => {
    const a = resolveStrategy("health_observations_minute");
    const b = resolveStrategy("health_observations_daily");
    expect(a.kind).toBe("skip");
    expect(b.kind).toBe("skip");
    if (a.kind === "skip") expect(a.reason).toMatch(/rollup_health_daily/);
    if (b.kind === "skip") expect(b.reason).toMatch(/rollup_health_daily/);
  });

  it("uses keyset on email for dev_test_credentials (text PK)", () => {
    expect(resolveStrategy("dev_test_credentials")).toEqual({
      kind: "keyset",
      column: "email",
    });
  });

  it("uses full-dump with a guard rail for daily_reminder_state (no PK)", () => {
    const s = resolveStrategy("daily_reminder_state");
    expect(s.kind).toBe("full");
    if (s.kind === "full") expect(s.maxRows).toBeGreaterThan(0);
  });

  it("registry overrides are all valid Strategy shapes", () => {
    for (const [table, strat] of Object.entries(_STRATEGY)) {
      const s = strat as Strategy;
      expect(table).toMatch(/^[a-z_]+$/);
      if (s.kind === "keyset") {
        expect(typeof s.column).toBe("string");
        expect(s.column.length).toBeGreaterThan(0);
      } else if (s.kind === "full") {
        expect(s.maxRows).toBeGreaterThan(0);
      } else if (s.kind === "skip") {
        expect(s.reason.length).toBeGreaterThan(0);
      } else {
        throw new Error(`unknown kind for ${table}`);
      }
    }
  });

  it("the default strategy is keyset on id", () => {
    expect(_DEFAULT_STRATEGY).toEqual({ kind: "keyset", column: "id" });
  });
});
