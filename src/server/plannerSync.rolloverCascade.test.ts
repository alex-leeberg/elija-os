import { afterEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { rpc },
}));

import { rolloverStalePlannedItems } from "./plannerSync.server";

afterEach(() => vi.clearAllMocks());

describe("rolloverStalePlannedItems", () => {
  it("uses the atomic parent-and-routine-child cleanup", async () => {
    rpc.mockResolvedValueOnce({ data: 3, error: null });

    await expect(rolloverStalePlannedItems("family-1", "2026-10-01")).resolves.toEqual({
      swept: 3,
    });
    expect(rpc).toHaveBeenCalledWith("rollover_stale_planned_items", {
      p_family_id: "family-1",
      p_cutoff_date: "2026-10-01",
    });
  });

  it("fails closed when the atomic cleanup fails", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "transaction aborted" } });

    await expect(rolloverStalePlannedItems("family-1", "2026-10-01")).rejects.toThrow(
      "rollover-stale-items-failed:transaction aborted",
    );
  });
});
