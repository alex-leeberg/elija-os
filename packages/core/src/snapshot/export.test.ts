import { describe, expect, it } from "vitest";

import { buildSnapshotBundle } from "./export";
import { SnapshotBundleSchema, importSnapshotBundle } from "./import";
import { scanText, scrubText } from "./scrubber";

const FIXED_NOW = () => new Date("2026-07-24T10:00:00.000Z");

describe("scrubber", () => {
  it("catches emails, phones and probable names", () => {
    const text = "Call Oma Petra at 0173-1234567 or mom@example.com about Elija";
    const findings = scanText(text);
    expect(findings.find((f) => f.kind === "email")?.value).toBe("mom@example.com");
    expect(findings.find((f) => f.kind === "phone")?.value).toContain("0173");
    // Elija is safelisted; Oma / Petra are not.
    const names = findings.filter((f) => f.kind === "name").map((f) => f.value);
    expect(names.some((n) => n.includes("Oma"))).toBe(true);
    expect(names.some((n) => n.includes("Elija"))).toBe(false);
  });

  it("replaces findings with stable placeholders", () => {
    const cleaned = scrubText("Anruf bei Oma Petra, 0173-1234567");
    expect(cleaned).not.toContain("Petra");
    expect(cleaned).not.toContain("0173");
    expect(cleaned).toContain("{{NAME}}");
    expect(cleaned).toContain("{{PHONE}}");
  });

  it("leaves whitelisted words alone", () => {
    expect(scrubText("Morgen Routine")).toBe("Morgen Routine");
    expect(scrubText("Ari, 6")).toBe("Ari, 6");
  });
});

describe("buildSnapshotBundle", () => {
  it("drops unknown columns and scrubs freeform strings", () => {
    const { bundle, preview } = buildSnapshotBundle(
      {
        saved_routines: [
          {
            id: "r1",
            name: "Anruf bei Oma Petra",
            routine_color: "blue",
            symbol: "☎",
            is_archived: false,
            created_at: "2026-01-01T00:00:00.000Z",
            updated_at: "2026-01-01T00:00:00.000Z",
            // forbidden columns that MUST be dropped:
            family_id: "leak",
            created_by: "leak",
            is_deleted: false,
          },
        ],
        symbol_sets: [
          {
            id: "s1",
            name: "Petra's set",
            description: null,
            license_notes: null,
            is_system: false,
            created_at: "2026-01-01T00:00:00.000Z",
            updated_at: "2026-01-01T00:00:00.000Z",
          },
        ],
      },
      FIXED_NOW,
    );

    const routine = bundle.tables.saved_routines[0];
    expect(routine).not.toHaveProperty("family_id");
    expect(routine).not.toHaveProperty("created_by");
    // Over-matching on capitalized DE words is acceptable — better a demo
    // that reads generic than one that leaks a real given name.
    expect(routine.name).toContain("{{NAME}}");
    expect(routine.name).not.toContain("Petra");
    expect(preview.piiFindings.total).toBeGreaterThan(0);
    expect(preview.piiFindings.byKind.name).toBeGreaterThan(0);
    expect(preview.tables.saved_routines.rowCount).toBe(1);
    expect(bundle.tables.symbol_sets[0].name).toBe("{{NAME}}'s set");
  });

  it("produces bundles that pass strict Zod re-validation", () => {
    const { bundle } = buildSnapshotBundle(
      {
        saved_routines: [
          {
            id: "r1",
            name: "Morgen",
            routine_color: "blue",
            symbol: "☀",
            is_archived: false,
            created_at: "2026-01-01T00:00:00.000Z",
            updated_at: "2026-01-01T00:00:00.000Z",
          },
        ],
      },
      FIXED_NOW,
    );
    expect(() => SnapshotBundleSchema.parse(bundle)).not.toThrow();
  });

  it("importSnapshotBundle merges deterministic mock health data", () => {
    const { bundle } = buildSnapshotBundle({}, FIXED_NOW);
    const dataset = importSnapshotBundle(bundle, { endsOn: "2026-07-24", days: 30 });
    expect(dataset.mock.child.displayName).toBe("Ari");
    expect(dataset.mock.observations.length).toBe(30 * 3);
    expect(dataset.mock.sleep.length).toBe(30);
    // Determinism check: same seed → identical values.
    const again = importSnapshotBundle(bundle, { endsOn: "2026-07-24", days: 30 });
    expect(again.mock.observations[0]).toEqual(dataset.mock.observations[0]);
  });

  it("rejects bundles containing unknown columns", () => {
    const bad = {
      schemaVersion: 1,
      generatedAt: "2026-07-24T10:00:00.000Z",
      tables: {
        symbol_sets: [],
        activity_concepts: [],
        symbol_assets: [],
        day_templates: [],
        day_template_blocks: [],
        saved_routines: [
          { id: "r1", name: "ok", family_id: "leak" }, // family_id not allowed
        ],
        saved_routine_items: [],
      },
    };
    expect(() => SnapshotBundleSchema.parse(bad)).toThrow(/unknown column/);
  });
});
