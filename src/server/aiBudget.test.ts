/**
 * Unit tests for the budget + pause gating helpers.
 *
 * We mock `@/integrations/supabase/client.server` so each test scenario
 * controls exactly what `family_settings` / `agent_goals` return.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, any> | null;

let familySettingsRow: Row = null;
let agentGoalRow: Row = null;
let walletBalanceRow: Row = { fish_balance: 1_000_000 };
const updates: Array<{ table: string; patch: any; eqValue: any }> = [];
const inserts: Array<{ table: string; row: any }> = [];

function makeQuery(table: string) {
  const ctx: any = { table, lastEq: null as any };
  const builder: any = {
    select: () => builder,
    eq: (_col: string, value: any) => {
      ctx.lastEq = value;
      return builder;
    },
    maybeSingle: async () => {
      if (table === "family_settings") return { data: familySettingsRow };
      if (table === "agent_goals") return { data: agentGoalRow };
      if (table === "wallet_balance") return { data: walletBalanceRow };
      return { data: null };
    },
    update: (patch: any) => {
      const upd: any = {
        eq: (_col: string, value: any) => {
          updates.push({ table, patch, eqValue: value });
          return Promise.resolve({ data: null, error: null });
        },
      };
      return upd;
    },
    insert: (row: any) => {
      inserts.push({ table, row });
      return Promise.resolve({ data: null, error: null });
    },
  };
  return builder;
}

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => makeQuery(table),
  },
}));

import { isAiPaused, isModuleEnabled, withAiBudget } from "./aiBudget.server";

beforeEach(() => {
  familySettingsRow = null;
  agentGoalRow = null;
  walletBalanceRow = { fish_balance: 1_000_000 };
  updates.length = 0;
  inserts.length = 0;
});
afterEach(() => vi.clearAllMocks());

describe("isAiPaused", () => {
  it("returns false when ai_paused_until is null", async () => {
    familySettingsRow = { ai_paused_until: null };
    expect(await isAiPaused("fam-1")).toBe(false);
  });
  it("returns false when ai_paused_until is in the past", async () => {
    familySettingsRow = { ai_paused_until: new Date(Date.now() - 60_000).toISOString() };
    expect(await isAiPaused("fam-1")).toBe(false);
  });
  it("returns true when ai_paused_until is in the future", async () => {
    familySettingsRow = { ai_paused_until: new Date(Date.now() + 60_000).toISOString() };
    expect(await isAiPaused("fam-1")).toBe(true);
  });
});

describe("isModuleEnabled", () => {
  it("false when row missing", async () => {
    agentGoalRow = null;
    expect(await isModuleEnabled("fam", "x")).toBe(false);
  });
  it("false when disabled", async () => {
    agentGoalRow = { enabled: false, paused_by_budget_at: null, is_deleted: false };
    expect(await isModuleEnabled("fam", "x")).toBe(false);
  });
  it("false when paused by budget", async () => {
    agentGoalRow = { enabled: true, paused_by_budget_at: new Date().toISOString(), is_deleted: false };
    expect(await isModuleEnabled("fam", "x")).toBe(false);
  });
  it("true when enabled and not paused", async () => {
    agentGoalRow = { enabled: true, paused_by_budget_at: null, is_deleted: false };
    expect(await isModuleEnabled("fam", "x")).toBe(true);
  });
});

describe("withAiBudget", () => {
  it("short-circuits with ai-paused when family AI is paused", async () => {
    familySettingsRow = { ai_paused_until: new Date(Date.now() + 60_000).toISOString() };
    const fn = vi.fn(async () => "ran");
    const out = await withAiBudget("fam", "slug", 5, fn);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.reason).toBe("ai-paused");
    expect(fn).not.toHaveBeenCalled();
  });

  it("short-circuits with module-disabled when goal is disabled", async () => {
    familySettingsRow = { ai_paused_until: null };
    agentGoalRow = { id: "g1", enabled: false, paused_by_budget_at: null, monthly_budget_cents: 0, spent_cents_current_month: 0, is_deleted: false };
    const fn = vi.fn(async () => "ran");
    const out = await withAiBudget("fam", "slug", 5, fn);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.reason).toBe("module-disabled");
    expect(fn).not.toHaveBeenCalled();
  });

  it("pauses the module and refuses when estimated spend exceeds budget", async () => {
    familySettingsRow = { ai_paused_until: null };
    agentGoalRow = { id: "g1", enabled: true, paused_by_budget_at: null, monthly_budget_cents: 100, spent_cents_current_month: 99, is_deleted: false };
    const fn = vi.fn(async () => "ran");
    const out = await withAiBudget("fam", "slug", 5, fn);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.reason).toBe("over-budget");
    expect(fn).not.toHaveBeenCalled();
    expect(updates.some((u) => u.table === "agent_goals" && u.patch.paused_by_budget_at)).toBe(true);
  });

  it("runs the fn and charges actualCents when under budget", async () => {
    familySettingsRow = { ai_paused_until: null };
    agentGoalRow = { id: "g1", enabled: true, paused_by_budget_at: null, monthly_budget_cents: 100, spent_cents_current_month: 10, is_deleted: false };
    const fn = vi.fn(async () => ({ value: 42 }));
    const out = await withAiBudget("fam", "slug", 3, fn, () => 7);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.result).toEqual({ value: 42 });
      expect(out.spentCents).toBe(17);
      expect(out.pausedByBudget).toBe(false);
    }
    expect(fn).toHaveBeenCalledOnce();
    const charge = updates.find((u) => u.table === "agent_goals" && "spent_cents_current_month" in u.patch);
    expect(charge?.patch.spent_cents_current_month).toBe(17);
    expect(charge?.patch.paused_by_budget_at).toBeNull();
  });

  it("auto-pauses when spend reaches budget after the run", async () => {
    familySettingsRow = { ai_paused_until: null };
    agentGoalRow = { id: "g1", enabled: true, paused_by_budget_at: null, monthly_budget_cents: 100, spent_cents_current_month: 95, is_deleted: false };
    const fn = vi.fn(async () => "ok");
    const out = await withAiBudget("fam", "slug", 5, fn);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.spentCents).toBe(100);
      expect(out.pausedByBudget).toBe(true);
    }
    const charge = updates.find((u) => u.patch.spent_cents_current_month === 100);
    expect(charge?.patch.paused_by_budget_at).toBeTruthy();
  });

  it("treats monthly_budget_cents=0 as unlimited", async () => {
    familySettingsRow = { ai_paused_until: null };
    agentGoalRow = { id: "g1", enabled: true, paused_by_budget_at: null, monthly_budget_cents: 0, spent_cents_current_month: 9_999_999, is_deleted: false };
    const fn = vi.fn(async () => "ok");
    const out = await withAiBudget("fam", "slug", 50, fn);
    expect(out.ok).toBe(true);
    expect(fn).toHaveBeenCalledOnce();
  });
});
