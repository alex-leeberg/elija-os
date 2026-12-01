/**
 * Brain Board — server functions for the Agentic Heart console.
 *
 * Returns module catalogue (read by any family member) and exposes
 * super-admin-only mutations: per-module enable, Master Pause, manual
 * budget reset.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  demoMemorySyncOrSeed,
  demoBrainBoardModules,
} from "@/lib/demo/demoBrainBoard";
import { isDemoSandboxFamily } from "@/lib/demo/sandboxPolicy";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

export type BrainBoardModule = {
  slug: string;
  title: string;
  titleEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  brainRegion: string | null;
  whyItMatters: string | null;
  whyItMattersEn: string | null;
  category: "active" | "pending" | "roadmap" | "meta";
  severityOnFail: "low" | "medium" | "critical";
  enabled: boolean;
  isLlm: boolean;
  scheduleCron: string | null;
  ownerRoute: string | null;
  monthlyBudgetCents: number;
  spentCentsCurrentMonth: number;
  pausedByBudget: boolean;
  estimatedMonthlyCostEur: number;
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
};

export type MemorySyncStateRow = {
  sourceType: string;
  lastSyncedAt: string;
  rowsEmbeddedTotal: number;
  rowsSkippedTotal: number;
  lastRunAt: string | null;
};

export type BrainBoardState = {
  isSuperAdmin: boolean;
  isFounder: boolean;
  aiPausedUntil: string | null;
  totalEstimatedMonthlyEur: number;
  totalSpentCentsCurrentMonth: number;
  fishBalance: number;
  modules: BrainBoardModule[];
  memorySync: MemorySyncStateRow[];
  childName: { de: string; en: string };
};

/** Replace the {{child_name}} placeholder used by the Medo persona copy. */
export function fillChildName(text: string | null, name: string): string | null {
  if (!text) return text;
  return text.replace(/\{\{\s*child_name\s*\}\}/gi, name);
}

export const getBrainBoardStateFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }): Promise<BrainBoardState> => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const client = supabaseAdmin as any;

    const [{ data: goals }, { data: settings }, { data: sync }, { data: child }] = await Promise.all([
      client
        .from("agent_goals")
        .select(
          "slug, title, title_en, description, description_en, brain_region, why_it_matters, why_it_matters_en, category, severity_on_fail, enabled, is_llm, schedule_cron, owner_route, monthly_budget_cents, spent_cents_current_month, paused_by_budget_at, estimated_monthly_cost_eur, last_run_at, last_status, last_error, is_deleted",
        )
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        .order("category", { ascending: true })
        .order("title", { ascending: true }),
      client
        .from("family_settings")
        .select("ai_paused_until")
        .eq("family_id", admin.familyId)
        .maybeSingle(),
      client
        .from("memory_sync_state")
        .select("source_type, last_synced_at, rows_embedded_total, rows_skipped_total, last_run_at")
        .eq("family_id", admin.familyId),
      client
        .from("child_profiles")
        .select("display_name")
        .eq("family_id", admin.familyId)
        .eq("is_active", true)
        .eq("is_deleted", false)
        .maybeSingle(),
    ]);

    // First-name only, with locale-appropriate fallback.
    const fullName: string | null = (child?.display_name ?? null) as string | null;
    const firstName = fullName ? fullName.trim().split(/\s+/)[0] : "";
    const childNameDe = firstName || "deinem Kind";
    const childNameEn = firstName || "your child";
    // We pick a single canonical substitution per language family-wide.
    // Modules are returned with strings already substituted so the UI can stay dumb.
    const subName = firstName || childNameDe; // DE is the project default; EN copy below uses childNameEn separately.

    const modules: BrainBoardModule[] = ((goals ?? []) as any[]).map((g) => ({
      slug: g.slug,
      title: fillChildName(g.title, subName) ?? g.title,
      titleEn: fillChildName(g.title_en, childNameEn),
      description: fillChildName(g.description, childNameDe),
      descriptionEn: fillChildName(g.description_en, childNameEn),
      brainRegion: g.brain_region,
      whyItMatters: fillChildName(g.why_it_matters, childNameDe),
      whyItMattersEn: fillChildName(g.why_it_matters_en, childNameEn),
      category: g.category,
      severityOnFail: g.severity_on_fail,
      enabled: Boolean(g.enabled),
      isLlm: Boolean(g.is_llm),
      scheduleCron: g.schedule_cron,
      ownerRoute: g.owner_route,
      monthlyBudgetCents: Number(g.monthly_budget_cents ?? 0),
      spentCentsCurrentMonth: Number(g.spent_cents_current_month ?? 0),
      pausedByBudget: Boolean(g.paused_by_budget_at),
      estimatedMonthlyCostEur: Number(g.estimated_monthly_cost_eur ?? 0),
      lastRunAt: g.last_run_at,
      lastStatus: g.last_status,
      lastError: g.last_error,
    }));

    const memorySync: MemorySyncStateRow[] = ((sync ?? []) as any[]).map((s) => ({
      sourceType: s.source_type,
      lastSyncedAt: s.last_synced_at,
      rowsEmbeddedTotal: Number(s.rows_embedded_total ?? 0),
      rowsSkippedTotal: Number(s.rows_skipped_total ?? 0),
      lastRunAt: s.last_run_at,
    }));

    // Public demo: the board is a showroom, not an ops console. Synthetic
    // tenants have no real cron history, so raw rows would render as
    // "failed"/"idle". Cosmetic only — nothing is written back.
    const isDemo = isDemoSandboxFamily(admin.familyId);
    const shownModules = isDemo ? demoBrainBoardModules(modules) : modules;
    const shownMemorySync = isDemo ? demoMemorySyncOrSeed(memorySync) : memorySync;

    const { data: walletRow } = await client
      .from("wallet_balance")
      .select("fish_balance")
      .eq("family_id", admin.familyId)
      .maybeSingle();
    const fishBalance = Math.max(0, Number(walletRow?.fish_balance ?? 0));

    return {
      isSuperAdmin: Boolean(admin.isSuperAdmin),
      isFounder: Boolean(admin.isFounder),
      aiPausedUntil: isDemo ? null : (settings?.ai_paused_until ?? null),
      totalEstimatedMonthlyEur: shownModules
        .filter((m) => m.enabled)
        .reduce((s, m) => s + m.estimatedMonthlyCostEur, 0),
      totalSpentCentsCurrentMonth: shownModules.reduce(
        (s, m) => s + m.spentCentsCurrentMonth,
        0,
      ),
      fishBalance,
      modules: shownModules,
      memorySync: shownMemorySync,
      childName: { de: childNameDe, en: childNameEn },
    };
  });

const SetModuleEnabledSchema = AccessTokenSchema.extend({
  slug: z.string().min(1).max(80),
  enabled: z.boolean(),
});

export const setModuleEnabledFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetModuleEnabledSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (!admin.isSuperAdmin) throw new Error("super-admin-required");
    const client = supabaseAdmin as any;
    await client
      .from("agent_goals")
      .update({
        enabled: data.enabled,
        // Toggling ON clears a budget-pause too — super-admin override.
        paused_by_budget_at: data.enabled ? null : undefined,
      })
      .eq("family_id", admin.familyId)
      .eq("slug", data.slug);
    return { ok: true };
  });

const SetAiPausedUntilSchema = AccessTokenSchema.extend({
  /** ISO 8601 timestamp or null to resume immediately. */
  pausedUntil: z.string().datetime().nullable(),
});

export const setAiPausedUntilFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetAiPausedUntilSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    if (!admin.isSuperAdmin) throw new Error("super-admin-required");
    const client = supabaseAdmin as any;
    await client.from("family_settings").upsert(
      {
        family_id: admin.familyId,
        ai_paused_until: data.pausedUntil,
        updated_by: admin.userId,
        created_by: admin.userId,
        is_deleted: false,
      },
      { onConflict: "family_id" },
    );
    return { ok: true, pausedUntil: data.pausedUntil };
  });
