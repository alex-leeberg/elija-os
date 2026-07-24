/**
 * Phase 3 audit fix — Gap 2: verify `maybeFileMedicalTrendProposal` is
 * idempotent per (family_id, metricKey) while a previous alert is still
 * pending. Otherwise the parent inbox floods on every agent turn.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from "vitest";

type Tracker = {
  table: string;
  selects: number;
  inserts: number;
  eqs: Array<[string, unknown]>;
  filters: Array<[string, string, unknown]>;
};

const trackers: Tracker[] = [];
let existingRowId: string | null = null;

vi.mock("@/integrations/supabase/client.server", () => {
  const makeChain = (table: string) => {
    const t: Tracker = { table, selects: 0, inserts: 0, eqs: [], filters: [] };
    trackers.push(t);
    const chain: any = {
      select: () => {
        t.selects += 1;
        return chain;
      },
      insert: () => {
        t.inserts += 1;
        return chain;
      },
      eq: (col: string, val: unknown) => {
        t.eqs.push([col, val]);
        return chain;
      },
      filter: (col: string, op: string, val: unknown) => {
        t.filters.push([col, op, val]);
        return chain;
      },
      limit: () => chain,
      maybeSingle: async () => ({ data: existingRowId ? { id: existingRowId } : null }),
      single: async () => ({ data: { id: "new-row" }, error: null }),
    };
    return chain;
  };
  return { supabaseAdmin: { from: (table: string) => makeChain(table) } };
});

const baseCtx = {
  metricKey: "weight",
  observations: [],
  documents: [],
  trend: {
    direction: "dropping" as const,
    bandDelta: -3,
    firstBand: "P75" as const,
    lastBand: "P10" as const,
  },
};

describe("maybeFileMedicalTrendProposal — idempotency (Phase 3 audit)", () => {
  afterEach(() => {
    trackers.length = 0;
    existingRowId = null;
  });

  it("returns the existing pending proposal id without inserting", async () => {
    existingRowId = "existing-alert-id";
    const { maybeFileMedicalTrendProposal } = await import("./bearAgent.medicalContext.server");
    const id = await maybeFileMedicalTrendProposal({
      familyId: "fam-1",
      ctx: baseCtx,
      createdBy: null,
    });
    expect(id).toBe("existing-alert-id");
    const proposalCalls = trackers.filter((t) => t.table === "ai_proposals");
    expect(proposalCalls.length).toBe(1);
    expect(proposalCalls[0].inserts).toBe(0);
    expect(proposalCalls[0].filters).toContainEqual(["input_payload->>metricKey", "eq", "weight"]);
  });

  it("inserts a new proposal when none is pending", async () => {
    existingRowId = null;
    const { maybeFileMedicalTrendProposal } = await import("./bearAgent.medicalContext.server");
    const id = await maybeFileMedicalTrendProposal({
      familyId: "fam-1",
      ctx: baseCtx,
      createdBy: null,
    });
    expect(id).toBe("new-row");
    const inserts = trackers
      .filter((t) => t.table === "ai_proposals")
      .reduce((sum, t) => sum + t.inserts, 0);
    expect(inserts).toBe(1);
  });
});
