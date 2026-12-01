/**
 * Tick-Tock Planner — rolling 3-day horizon cron (deterministic engine).
 *
 * For each family with `proactive_prep_enabled = true`:
 *   For each date in [today, today+1, today+2]:
 *     1. AUTO-TAG PASS — if planned_days.day_type_source != 'manual',
 *        resolve the auto day_type from the cached `calendar_days` row
 *        (Bavarian holiday calendar by default) and stamp it on the row,
 *        creating the planned_day if missing.
 *     0. LEARNING — once per Elija day, lived days become templates for
 *        uncovered weekday/day-type archetypes (`runTemplateLearningIfDue`).
 *     2. TEMPLATE PASS — the ranked best template fills an empty day; a day
 *        the bear prepared itself and nobody touched may switch to a better
 *        template (never today). Every bear pick leaves a day note.
 *     3. AI FALLBACK — ONLY when no template fits, the day is still empty,
 *        AND `family_settings.ai_autofill_enabled = true`, call
 *        `aiFillGapsAsService`. The AI is quarantined — it cannot run when
 *        a template exists or when the toggle is off.
 *
 * Skips locked days and `cleared_at` days entirely.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { assertCronCaller } from "@/server/cronAuth.server";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { syncDuePromisesForDate } from "@/server/wishPromisePlan.server";
import { elijaDayKey } from "@/lib/time/berlinNow";
import { addDaysIso } from "@/lib/planner/today";
import { aiFillGapsAsService } from "@/server/dayPlanCore.server";
import {
  getFirstFamilyAdminUserId,
  loadFamilyAutomationSettings,
  resolveDayTypeForDate,
} from "@/server/planner/dayResolver.server";
import { prepareDayWithBestTemplate, runTemplateLearningIfDue } from "@/server/templateLearning.server";
import {
  DEMO_MASTER_FAMILY_ID,
  DEMO_SANDBOX_FAMILY_ID,
} from "@/lib/demo/sandboxPolicy";

type DayPassOutcome =
  | "skipped_locked"
  | "skipped_cleared"
  | "skipped_no_admin"
  | "auto_tagged"
  | "template_applied"
  | "ai_filled"
  | "left_empty";

export const Route = createFileRoute("/api/public/cron/rolling-horizon")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await assertCronCaller(request);
        if (denied) return denied;
        const client = supabaseAdmin as any;
        // Guide companion emails ride on this two-hourly tick (no extra schedule); failures never block planning.
        const guideDrip = await import("@/server/guideDrip.server").then((m) => m.runGuideDrip()).catch((e) => ({ error: String(e).slice(0, 200) }));

        const wrapped = await withGoalRun("proactive_planning_horizon", async () => {
          const { data: settings, error: settingsError } = await client
            .from("family_settings")
            .select("family_id, proactive_prep_enabled")
            .eq("proactive_prep_enabled", true)
            .eq("is_deleted", false)
            // The demo tenants are curated + rebuilt by the demo reset only.
            // Auto-planning here created empty days that hid the curated day.
            .not(
              "family_id",
              "in",
              `(${DEMO_MASTER_FAMILY_ID},${DEMO_SANDBOX_FAMILY_ID})`,
            );
          if (settingsError) {
            throw new Error(`settings-query-failed: ${settingsError.message}`);
          }

          const todayIso = elijaDayKey();
          const dates = [
            addDaysIso(todayIso, 0),
            addDaysIso(todayIso, 1),
            addDaysIso(todayIso, 2),
          ];

          const summary: Record<DayPassOutcome, number> = {
            skipped_locked: 0,
            skipped_cleared: 0,
            skipped_no_admin: 0,
            auto_tagged: 0,
            template_applied: 0,
            ai_filled: 0,
            left_empty: 0,
          };
          const warnings: string[] = [];

          for (const s of (settings ?? []) as Array<{ family_id: string }>) {
            const familyId = s.family_id;
            const adminUserId = await getFirstFamilyAdminUserId(familyId);
            if (!adminUserId) {
              summary.skipped_no_admin += dates.length;
              continue;
            }
            const automation = await loadFamilyAutomationSettings(familyId);
            // Learn first, so the look-ahead days already use what was learned.
            await runTemplateLearningIfDue(familyId).catch((e) =>
              warnings.push(`${familyId}: template-learning ${e instanceof Error ? e.message : String(e)}`),
            );

            for (const planDate of dates) {
              try {
                const outcome = await runDayPass(
                  familyId,
                  adminUserId,
                  planDate,
                  automation.aiAutofillEnabled,
                );
                summary[outcome] += 1;
                // Timed wish promises ride in after the template is laid down.
                if (outcome !== "skipped_locked" && outcome !== "skipped_cleared") {
                  await syncDuePromisesForDate(familyId, planDate).catch((e) =>
                    warnings.push(`${familyId}/${planDate}: promise-plan ${e instanceof Error ? e.message : String(e)}`),
                  );
                }
                // The parent is promised "today + the next two days are always
                // planned". A silently empty look-ahead day breaks that
                // promise, so surface it as a warning instead of a counter.
                if (outcome === "left_empty" && planDate !== todayIso) {
                  warnings.push(`${familyId}/${planDate}: no template matched, day left empty`);
                }
              } catch (err) {
                const msg = `${familyId}/${planDate}: ${err instanceof Error ? err.message : String(err)}`;
                console.error("[rolling-horizon] day-pass failed", msg);
                warnings.push(msg);
              }
            }
          }

          return { summary, warnings };
        });

        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 1000) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result, guideDrip });
      },
    },
  },
});

async function runDayPass(
  familyId: string,
  userId: string,
  planDate: string,
  aiAutofillEnabled: boolean,
): Promise<DayPassOutcome> {
  const client = supabaseAdmin as any;

  // Step 1 — Snapshot current planned_day.
  const { data: dayRow } = await client
    .from("planned_days")
    .select("id, is_locked, cleared_at, day_type, day_type_source")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();

  if (dayRow?.is_locked) return "skipped_locked";
  if (dayRow?.cleared_at) return "skipped_cleared";

  // Step 2 — Auto-tag pass (only when not manually overridden).
  const resolvedTag = await resolveDayTypeForDate(familyId, planDate);
  let didAutoTag = false;
  if (resolvedTag.source !== "manual" && dayRow?.day_type !== resolvedTag.dayType) {
    if (dayRow?.id) {
      await client
        .from("planned_days")
        .update({
          day_type: resolvedTag.dayType,
          day_type_source: "auto",
          updated_by: userId,
        })
        .eq("id", dayRow.id);
    } else {
      await client.from("planned_days").insert({
        family_id: familyId,
        plan_date: planDate,
        day_type: resolvedTag.dayType,
        day_type_source: "auto",
        status: "draft",
        source: "cron",
        created_by: userId,
        updated_by: userId,
      });
    }
    didAutoTag = true;
  }

  const effectiveDayType =
    resolvedTag.source === "manual" ? (dayRow!.day_type as typeof resolvedTag.dayType) : resolvedTag.dayType;

  // Step 3 — How many items already on the day?
  let itemCount = 0;
  const { data: refreshedDay } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (refreshedDay?.id) {
    const { count } = await client
      .from("planned_day_items")
      .select("id", { count: "exact", head: true })
      .eq("planned_day_id", refreshedDay.id)
      .eq("is_deleted", false);
    itemCount = count ?? 0;
  }

  // Step 4 — Template pass: an empty day gets the best template; a day the
  // bear prepared itself and nobody touched may move to a better one. Today
  // is never rebuilt once it has rows.
  const outcome = await prepareDayWithBestTemplate(familyId, userId, planDate, effectiveDayType, {
    allowRepick: planDate !== elijaDayKey(),
  });
  if (outcome === "applied" || outcome === "repicked") return "template_applied";
  if (itemCount === 0 && outcome === "no_template") {
    // Step 5 — AI fallback (quarantined: requires explicit family opt-in).
    if (aiAutofillEnabled) {
      await aiFillGapsAsService(familyId, userId, planDate, {
        manualContext: "Rolling horizon — no template available; AI fallback enabled.",
      });
      return "ai_filled";
    }
    return didAutoTag ? "auto_tagged" : "left_empty";
  }

  return didAutoTag ? "auto_tagged" : "left_empty";
}
