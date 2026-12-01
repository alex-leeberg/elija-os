import { describe, it, expect } from "vitest";

import { assertBackupContent } from "./backupContentAssertion";

const ok = {
  tables: [
    { table: "families", rows: 3 },
    { table: "health_observations", rows: 120 },
    { table: "wallet_ledger", rows: 0 },
    { table: "profiles", rows: 4 },
  ],
};

describe("assertBackupContent", () => {
  it("passes a complete backup", () => {
    expect(assertBackupContent(ok)).toEqual([]);
  });

  it("allows an empty wallet_ledger", () => {
    expect(assertBackupContent(ok).join()).not.toContain("wallet_ledger");
  });

  it("flags a missing core table", () => {
    const problems = assertBackupContent({
      tables: ok.tables.filter((t) => t.table !== "wallet_ledger"),
    });
    expect(problems).toEqual(["core table wallet_ledger missing from backup manifest"]);
  });

  it("flags an empty families dump", () => {
    const problems = assertBackupContent({
      tables: ok.tables.map((t) => (t.table === "families" ? { ...t, rows: 0 } : t)),
    });
    expect(problems).toEqual(["core table families dumped 0 rows"]);
  });

  it("flags skipped and failed core tables", () => {
    const problems = assertBackupContent({
      tables: [{ table: "wallet_ledger", rows: 1 }],
      skipped: [{ table: "families" }],
      failures: [{ table: "health_observations" }],
    });
    expect(problems).toContain("core table families was skipped by the strategy registry");
    expect(problems).toContain("core table health_observations failed to dump");
  });

  it("flags a core table that recorded an error", () => {
    const problems = assertBackupContent({
      tables: [
        { table: "families", rows: 0, error: "timeout" },
        { table: "health_observations", rows: 1 },
        { table: "wallet_ledger", rows: 0 },
      ],
    });
    expect(problems).toEqual(["core table families errored: timeout"]);
  });
});
