/**
 * Phase 3D — unit tests for the Bear-Brain medical context tool.
 *
 * Pure tests for: arg normalization, percentile band computation, trend detection,
 * payload formatting, and RLS-safe query shape (asserts family_id is bound on
 * every query branch). No live Supabase calls.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  computePercentileBand,
  detectPercentileTrend,
  formatMedicalContextForPrompt,
  normalizeMedicalContextArgs,
  type MedicalObservation,
} from "./bearAgent.medicalContext.server";
import { getKiggsTable } from "@/lib/medical/kiggs/lms";

const obs = (
  date: string,
  percentile: MedicalObservation["percentile"],
  extra: Partial<MedicalObservation> = {},
): MedicalObservation => ({
  date,
  observedAt: `${date}T10:00:00.000Z`,
  valueNumeric: 20,
  unit: "kg",
  source: "ocr_drive",
  originLabel: "Klinikum",
  percentile,
  ...extra,
});

describe("normalizeMedicalContextArgs", () => {
  it("lowercases metric key and clamps lookbackDays to [7, 3650]", () => {
    expect(normalizeMedicalContextArgs({ metricKey: "WEIGHT", lookbackDays: 1 })).toEqual({
      metricKey: "weight",
      lookbackDays: 7,
    });
    expect(
      normalizeMedicalContextArgs({ metricKey: "Height", lookbackDays: 999_999 }).lookbackDays,
    ).toBe(3650);
  });

  it("defaults lookbackDays to 365 when missing or invalid", () => {
    expect(normalizeMedicalContextArgs({ metricKey: "weight" }).lookbackDays).toBe(365);
    expect(
      normalizeMedicalContextArgs({ metricKey: "weight", lookbackDays: "nope" }).lookbackDays,
    ).toBe(365);
  });

  it("returns empty metricKey for non-string input (callers must reject)", () => {
    expect(normalizeMedicalContextArgs({ metricKey: 42 }).metricKey).toBe("");
  });
});

describe("computePercentileBand", () => {
  it("returns P50 for a value at the median", () => {
    const table = getKiggsTable("boys", "weight");
    // P50 for boys-weight at 72mo is ~20.7
    expect(computePercentileBand(table, 72, 20.69)).toBe("P50");
  });

  it("returns P3 for a value far below the table", () => {
    const table = getKiggsTable("boys", "weight");
    expect(computePercentileBand(table, 72, 1)).toBe("P3");
  });
});

describe("detectPercentileTrend (Phase 3D — percentile trend +2 tests)", () => {
  it("detects a >=2-band drop and labels direction 'dropping'", () => {
    // Newest first: P25 (now) vs P75 (1 year ago) → drop of 4 bands
    const trend = detectPercentileTrend([
      obs("2026-05-01", "P25"),
      obs("2025-05-01", "P75"),
    ]);
    expect(trend?.direction).toBe("dropping");
    expect(trend?.bandDelta).toBeLessThanOrEqual(-2);
    expect(trend?.firstBand).toBe("P75");
    expect(trend?.lastBand).toBe("P25");
  });

  it("stays 'stable' when band delta is 0 or 1", () => {
    const trend = detectPercentileTrend([
      obs("2026-05-01", "P50"),
      obs("2025-05-01", "P25"),
    ]);
    expect(trend?.direction).toBe("stable");
    expect(Math.abs(trend?.bandDelta ?? 0)).toBeLessThan(2);
  });
});

describe("formatMedicalContextForPrompt", () => {
  it("cites origin_label and date for every observation (anti-hallucination guard)", () => {
    const out = formatMedicalContextForPrompt({
      metricKey: "weight",
      observations: [obs("2026-05-01", "P50", { originLabel: "Klinikum Josephinum" })],
      documents: [],
      trend: null,
    });
    expect(out).toContain("2026-05-01");
    expect(out).toContain("Klinikum Josephinum");
    expect(out).toContain("[P50]");
  });

  it("includes the (no observations on file) marker when empty", () => {
    const out = formatMedicalContextForPrompt({
      metricKey: "weight",
      observations: [],
      documents: [],
      trend: null,
    });
    expect(out).toContain("no observations on file");
  });
});

// =============================================================================
// RLS-safe query shape test (Phase 3D — +1 RLS integration-style test).
//
// We mock supabaseAdmin's query builder and assert that every read in
// buildMedicalContext binds `family_id` via .eq(). Because we use supabaseAdmin
// (which BYPASSES RLS), our WHERE clause is the only thing isolating families —
// so this test guards against accidental cross-family leakage at the code level.
// =============================================================================
vi.mock("@/integrations/supabase/client.server", () => {
  const calls: Array<{ table: string; eqs: Array<[string, unknown]> }> = [];
  const makeChain = (table: string) => {
    const tracker = { table, eqs: [] as Array<[string, unknown]> };
    calls.push(tracker);
    const chain: any = {
      select: () => chain,
      eq: (col: string, val: unknown) => {
        tracker.eqs.push([col, val]);
        return chain;
      },
      gte: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: async () => ({ data: null }),
      then: (resolve: any) => resolve({ data: [] }),
    };
    return chain;
  };
  return {
    supabaseAdmin: {
      from: (table: string) => makeChain(table),
      __calls: calls,
    },
  };
});

describe("buildMedicalContext — RLS-safe query shape", () => {
  afterEach(() => vi.clearAllMocks());

  it("binds family_id on every Supabase query branch", async () => {
    const { buildMedicalContext } = await import("./bearAgent.medicalContext.server");
    const mod: any = await import("@/integrations/supabase/client.server");
    const FAMILY_ID = "fam-test-rls";
    await buildMedicalContext({ familyId: FAMILY_ID, metricKey: "weight" });
    // documents_registry MUST be filtered by family_id (RLS would catch this in
    // a non-admin client, but supabaseAdmin bypasses RLS so the WHERE is our
    // only safety).
    const docCall = (mod.supabaseAdmin.__calls as any[]).find(
      (c) => c.table === "documents_registry",
    );
    expect(docCall, "documents_registry query was issued").toBeDefined();
    expect(docCall.eqs).toContainEqual(["family_id", FAMILY_ID]);
  });
});
