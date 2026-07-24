/**
 * Phase 2 post-release Bug 1 regression — template-owned planned_day_items
 * (planned_day_id IS NULL) must be returned by `fetchPlannedItem`. The
 * previous embed-based query returned `data: null` for these rows via
 * `.maybeSingle()`, which caused `removePlannedItem` to early-return and
 * silently leave `is_deleted = false`. This test asserts the new
 * split-fetch path skips the `planned_days` lookup entirely when
 * planned_day_id is null, and surfaces the row to the caller.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: unknown };
const responses = new Map<string, Resp[]>();
const calls: Array<{ table: string; filters: Array<[string, ...unknown[]]> }> = [];

function enqueue(table: string, ...items: Resp[]) {
  const q = responses.get(table) ?? [];
  q.push(...items);
  responses.set(table, q);
}
function takeResponse(table: string): Resp {
  const q = responses.get(table);
  if (!q || q.length === 0) return { data: null, error: null };
  return q.shift()!;
}

vi.mock("@/integrations/supabase/client.server", () => {
  function builder(table: string) {
    const filters: Array<[string, ...unknown[]]> = [];
    const chain: Record<string, unknown> = {};
    const pass = ["select", "eq", "is", "in", "order", "limit", "neq"];
    pass.forEach((m) => {
      (chain as any)[m] = (...args: unknown[]) => {
        if (m !== "select") filters.push([m, ...args]);
        return chain;
      };
    });
    (chain as any).maybeSingle = () => {
      calls.push({ table, filters: [...filters] });
      return Promise.resolve(takeResponse(table));
    };
    return chain;
  }
  return {
    supabaseAdmin: { from: vi.fn((t: string) => builder(t)) },
  };
});

import { fetchPlannedItem } from "./plannerSync.server";

beforeEach(() => {
  responses.clear();
  calls.length = 0;
});
afterEach(() => vi.clearAllMocks());

describe("fetchPlannedItem — template-owned rows (planned_day_id IS NULL)", () => {
  it("returns the template row without joining planned_days", async () => {
    const templateRow = {
      id: "4e2e7bb9-109f-48c4-b4eb-d835b9ec3d2a",
      planned_day_id: null,
      template_id: "c4e4b5fc-0516-4135-b894-eb158b6e2f17",
      family_id: "fam-1",
      position: 2,
      day_segment: "morning",
      label: "Hände waschen",
      is_locked: false,
      source: "template",
    };
    enqueue("planned_day_items", { data: templateRow, error: null });

    const result = await fetchPlannedItem(templateRow.id, "fam-1");

    expect(result, "fetchPlannedItem must return the template row").not.toBeNull();
    expect(result!.id).toBe(templateRow.id);
    expect(result!.planned_days).toBeNull();
    // Only one query was issued — no planned_days lookup happened.
    expect(calls.filter((c) => c.table === "planned_days")).toHaveLength(0);
    expect(calls.filter((c) => c.table === "planned_day_items")).toHaveLength(1);
  });

  it("loads planned_days only when planned_day_id is present", async () => {
    const liveRow = {
      id: "live-1",
      planned_day_id: "day-1",
      template_id: null,
      family_id: "fam-1",
      position: 0,
      day_segment: "morning",
      label: "Schule",
      is_locked: false,
      source: "template",
    };
    enqueue("planned_day_items", { data: liveRow, error: null });
    enqueue("planned_days", {
      data: { plan_date: "2026-05-21", family_id: "fam-1", is_locked: false },
      error: null,
    });

    const result = await fetchPlannedItem("live-1", "fam-1");
    expect(result!.planned_days).toEqual({
      plan_date: "2026-05-21",
      family_id: "fam-1",
      is_locked: false,
    });
    expect(calls.filter((c) => c.table === "planned_days")).toHaveLength(1);
  });

  it("returns null when the item row itself is missing", async () => {
    enqueue("planned_day_items", { data: null, error: null });
    const result = await fetchPlannedItem("missing", "fam-1");
    expect(result).toBeNull();
    expect(calls.filter((c) => c.table === "planned_days")).toHaveLength(0);
  });
});
