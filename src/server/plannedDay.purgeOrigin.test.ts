/**
 * v4 Slice B — purgeAiOriginTaggedItems builds the right Supabase query chain.
 *
 * We mock supabaseAdmin so the test is pure (no real DB). It asserts:
 *   1. Returns {deleted: 0} when no planned_day exists.
 *   2. When the day exists, the update chain pins planned_day_id, family_id,
 *      is_locked=false, is_deleted=false, completed_at IS NULL, and a
 *      metadata->>'origin' LIKE filter built from the cron's origin prefix.
 *   3. Soft-delete semantics: update sets is_deleted=true (never raw delete).
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const recorded: {
  selectFilters: Array<[string, unknown]>;
  updateChain: { update?: Record<string, unknown>; eqs: Array<[string, unknown]>; isCalls: Array<[string, unknown]>; likeCalls: Array<[string, string]> };
  updatePayload?: Record<string, unknown>;
} = {
  selectFilters: [],
  updateChain: { eqs: [], isCalls: [], likeCalls: [] },
};

let dayExists = true;
let purgedRows: Array<{ id: string }> = [];

vi.mock("@/integrations/supabase/client.server", () => {
  const fromHandlers = {
    planned_days: () => {
      const chain: any = {
        eq: (col: string, val: unknown) => {
          recorded.selectFilters.push([col, val]);
          return chain;
        },
        maybeSingle: async () => ({ data: dayExists ? { id: "pd-1" } : null }),
        select: () => chain,
      };
      return chain;
    },
    planned_day_items: () => {
      const chain: any = {
        update: (payload: Record<string, unknown>) => {
          recorded.updateChain.update = payload;
          recorded.updatePayload = payload;
          return chain;
        },
        eq: (col: string, val: unknown) => {
          recorded.updateChain.eqs.push([col, val]);
          return chain;
        },
        is: (col: string, val: unknown) => {
          recorded.updateChain.isCalls.push([col, val]);
          return chain;
        },
        like: (col: string, val: string) => {
          recorded.updateChain.likeCalls.push([col, val]);
          return chain;
        },
        select: () => Promise.resolve({ data: purgedRows, error: null }),
      };
      return chain;
    },
  } as const;
  return {
    supabaseAdmin: {
      from: (table: keyof typeof fromHandlers) => fromHandlers[table](),
    },
  };
});

import { purgeAiOriginTaggedItems } from "./plannedDay.server";

afterEach(() => {
  recorded.selectFilters = [];
  recorded.updateChain = { eqs: [], isCalls: [], likeCalls: [] };
  recorded.updatePayload = undefined;
  dayExists = true;
  purgedRows = [];
});

describe("purgeAiOriginTaggedItems", () => {
  it("returns {deleted: 0} when no planned_day exists for the date", async () => {
    dayExists = false;
    const out = await purgeAiOriginTaggedItems("fam-1", "2026-05-22", "rolling-horizon");
    expect(out).toEqual({ deleted: 0 });
    expect(recorded.updateChain.update).toBeUndefined();
  });

  it("pins family + day + lock/completion/deletion filters and origin LIKE", async () => {
    purgedRows = [{ id: "a" }, { id: "b" }];
    const out = await purgeAiOriginTaggedItems("fam-1", "2026-05-22", "rolling-horizon");
    expect(out).toEqual({ deleted: 2 });

    // soft-delete payload (never a raw .delete())
    expect(recorded.updatePayload).toEqual({
      is_deleted: true,
      deletion_reason: "purge:rolling-horizon",
    });
    // hard constraints on the update chain
    expect(recorded.updateChain.eqs).toEqual(
      expect.arrayContaining([
        ["planned_day_id", "pd-1"],
        ["family_id", "fam-1"],
        ["is_locked", false],
        ["is_deleted", false],
      ]),
    );
    expect(recorded.updateChain.isCalls).toEqual([["completed_at", null]]);
    expect(recorded.updateChain.likeCalls).toEqual([
      ["metadata->>origin", "ai:rolling-horizon:%"],
    ]);
  });

  it("uses a cron-specific origin prefix (sleep-guardian)", async () => {
    purgedRows = [];
    await purgeAiOriginTaggedItems("fam-1", "2026-05-22", "sleep-guardian");
    expect(recorded.updateChain.likeCalls).toEqual([
      ["metadata->>origin", "ai:sleep-guardian:%"],
    ]);
  });
});
