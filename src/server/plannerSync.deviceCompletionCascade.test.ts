/**
 * Slice C regression: device completion of a routine parent must
 * cascade `completed_at` to all live children of the routine in Store B.
 *
 * The legacy B→A mirror has been removed — Store B is the single source of
 * truth. This test verifies the cascade UPDATE happens and asserts that no
 * `planned_days` lookup (the old mirror's first call) fires.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// --- Per-table response queues (FIFO, consumed by terminal awaits). ----------
type Resp = { data?: unknown; error?: unknown };
const responses = new Map<string, Resp[]>();
const calls: Array<{ table: string; op: string; payload?: unknown; filters: Array<[string, ...unknown[]]> }> = [];
const rpcCalls: Array<{ fn: string; args: unknown }> = [];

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
    let currentOp = "select";
    let payload: unknown = undefined;
    const chain: Record<string, unknown> = {};
    const pass = ["select", "eq", "contains", "is", "order", "limit", "in", "neq"];
    pass.forEach((m) => {
      (chain as any)[m] = (...args: unknown[]) => {
        if (m !== "select") filters.push([m, ...args]);
        return chain;
      };
    });
    (chain as any).update = (patch: unknown) => {
      currentOp = "update";
      payload = patch;
      return chain;
    };
    (chain as any).insert = (patch: unknown) => {
      currentOp = "insert";
      payload = patch;
      calls.push({ table, op: "insert", payload, filters: [...filters] });
      return Promise.resolve(takeResponse(table));
    };
    (chain as any).maybeSingle = () => {
      calls.push({ table, op: "select.maybeSingle", filters: [...filters] });
      return Promise.resolve(takeResponse(table));
    };
    (chain as any).then = (onFulfilled: (r: Resp) => unknown, onRejected?: (e: unknown) => unknown) => {
      // Terminal for update / multi-row select chains.
      calls.push({ table, op: currentOp, payload, filters: [...filters] });
      return Promise.resolve(takeResponse(table)).then(onFulfilled, onRejected);
    };
    return chain;
  }
  return {
    supabaseAdmin: {
      from: vi.fn((t: string) => builder(t)),
      rpc: vi.fn((fn: string, args: unknown) => {
        rpcCalls.push({ fn, args });
        return Promise.resolve({ error: null });
      }),
    },
  };
});

import { completeDevicePlannerItem } from "./plannerSync.server";

beforeEach(() => {
  responses.clear();
  calls.length = 0;
  rpcCalls.length = 0;
});
afterEach(() => vi.clearAllMocks());

describe("completeDevicePlannerItem — routine cascade (Slice C, no mirror)", () => {
  it("cascades completed_at to all live children when parent is a routine, and never touches planned_days", async () => {
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const occurredAt = "2026-05-21T08:00:00.000Z";
    const parentId = "11111111-1111-4111-8111-111111111111";

    // 1) findDeviceSession → device_sessions select.maybeSingle
    enqueue("device_sessions", {
      data: {
        id: "sess-1",
        device_id: "dev-1",
        family_id: "fam-1",
        expires_at: futureExpiry,
        is_deleted: false,
      },
      error: null,
    });
    // 2) findDeviceSession sliding-TTL update (.then).
    enqueue("device_sessions", { error: null });

    // 3) Replay-check on event_logs → select.maybeSingle → { data: null }
    enqueue("event_logs", { data: null, error: null });

    // 4) planned_day_items lookup → routine parent row
    enqueue(
      "planned_day_items",
      { data: { id: parentId, activity_concept_id: "concept-1", is_deleted: false, is_routine: true }, error: null },
      // 5) single-row completion update (.then)
      { error: null },
      // 6) cascade update across live children (.then)
      { error: null },
    );

    // 7) Final event_logs insert. The legacy planned_days lookup (mirror) is gone.
    enqueue("event_logs", { error: null });

    const result = await completeDevicePlannerItem({
      deviceToken: "tok-xyz",
      plannedDayItemId: parentId,
      mutationId: "mut-1",
      localQueueItemId: "lq-1",
      conceptId: "concept-1",
      label: "Morning Routine",
      position: 0,
      eventType: "activity_completed",
      occurredAt,
    } as any);

    expect(result).toEqual({ ok: true });

    const pdiOps = calls.filter((c) => c.table === "planned_day_items");
    expect(pdiOps).toHaveLength(3);

    const updateOps = pdiOps.filter((c) => c.op === "update");
    expect(updateOps).toHaveLength(2);

    const cascade = updateOps.find((c) =>
      c.filters.some((f) => f[0] === "eq" && f[1] === "parent_item_id" && f[2] === parentId),
    );
    expect(cascade, "expected cascade update with parent_item_id filter").toBeTruthy();
    expect((cascade!.payload as any).completed_at).toBe(occurredAt);
    expect(cascade!.filters).toEqual(
      expect.arrayContaining([
        ["eq", "parent_item_id", parentId],
        ["eq", "family_id", "fam-1"],
        ["eq", "is_deleted", false],
        ["is", "completed_at", null],
      ]),
    );

    // Slice C guard: the dead B→A mirror must NOT query planned_days.
    const mirrorLookup = calls.find((c) => c.table === "planned_days");
    expect(mirrorLookup, "mirrorPlannedDayToLive is dead — planned_days must not be queried").toBeFalsy();

    const lastEvent = calls.filter((c) => c.table === "event_logs").pop();
    expect(lastEvent?.op).toBe("insert");
  });

  it("does NOT cascade when the completed item is a single (non-routine) child", async () => {
    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const childId = "22222222-2222-4222-8222-222222222222";

    enqueue("device_sessions", {
      data: {
        id: "sess-2",
        device_id: "dev-2",
        family_id: "fam-2",
        expires_at: futureExpiry,
        is_deleted: false,
      },
      error: null,
    });
    enqueue("device_sessions", { error: null });
    enqueue("event_logs", { data: null, error: null });

    enqueue(
      "planned_day_items",
      { data: { id: childId, activity_concept_id: "c-2", is_deleted: false, is_routine: false }, error: null },
      // Single-row completion update.
      { error: null },
      // maybeRollupRoutineParent lookup (parent fetch). Return null → no roll-up.
      { data: null, error: null },
    );
    enqueue("event_logs", { error: null });

    const result = await completeDevicePlannerItem({
      deviceToken: "tok-2",
      plannedDayItemId: childId,
      mutationId: "mut-2",
      eventType: "activity_completed",
    } as any);

    expect(result).toEqual({ ok: true });

    const updates = calls.filter((c) => c.table === "planned_day_items" && c.op === "update");
    // Only the single-row update; no parent_item_id cascade.
    expect(updates).toHaveLength(1);
    expect(
      updates[0].filters.some((f) => f[0] === "eq" && f[1] === "parent_item_id"),
    ).toBe(false);
  });
});
