/**
 * "Tag entlasten" — server side of the rule-based relief path.
 *
 * The decision itself is pure (`planDayRelief`); this module only gathers the
 * facts (start charge, anchor, remaining rows, their fixed/locked flags) and
 * executes the outcome through the SAME safe write paths a parent would use:
 * `removePlannedItem` for the dropped drains and `addPlannedItem` for optional
 * recovery rows. No AI, no cost, no new mutation surface.
 *
 * The past never moves: candidate selection runs through `splitDayAtNow` inside
 * `planDayRelief`, and today's removals go through the transactional
 * `day_flow_apply_item_command` path that `removePlannedItem` already uses.
 */

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { planDayRelief, type RelieveItem } from "@elija-os/core/planner/relieveDay";
import { tideDelta } from "@elija-os/core/energy/tide";
import { ENERGY_FLOOR } from "@elija-os/core/energy/ledger";
import { berlinMinutesOfDay, elijaDayKey } from "@elija-os/core/time/berlinNow";

import { getEnergyLedgerStateAsService } from "./energyLedger.server";
import { addPlannedItem, getVerifiedAdminFamily, removePlannedItem } from "./plannerSync.server";

export type DayReliefResult = {
  ok: boolean;
  removed: number;
  recoveryAdded: number;
  forecastBefore: number;
  forecastAfter: number;
  reachedTarget: boolean;
};

type RecoveryConcept = {
  id: string;
  conceptKey: string;
  label: string;
  symbol: string | null;
  delta: number;
  minDurationSeconds: number | null;
};

/**
 * Recovery pick. Tide Model first: the family's own `regulates` activities
 * (zero demand, self-steered — may be loud: trampoline, bike). Only when the
 * family has none yet, fall back to the strongest legacy charge-up.
 */
async function findRecoveryConcept(familyId: string): Promise<RecoveryConcept | null> {
  const client = supabaseAdmin as any;
  const cols = "id, concept_id, label, symbol, energy_delta, energy_impact, min_duration_seconds";
  const { data: regulating } = await client
    .from("activity_concepts")
    .select(cols)
    .eq("family_id", familyId)
    .eq("demand_level", "regulates")
    .eq("is_deleted", false)
    .limit(50);
  const tidePick = ((regulating ?? []) as any[])
    .map((row) => {
      const minutes = row.min_duration_seconds ? Math.round(row.min_duration_seconds / 60) : 30;
      return {
        id: row.id as string,
        conceptKey: (row.concept_id ?? "").toString(),
        label: (row.label ?? "").toString(),
        symbol: row.symbol as string | null,
        delta: tideDelta({ demand: "regulates", durationMinutes: Math.max(15, minutes) }),
        minDurationSeconds: row.min_duration_seconds as number | null,
      };
    })
    .filter((row) => row.conceptKey && row.label && row.delta > 0)
    .sort((a, b) => b.delta - a.delta)[0];
  if (tidePick) return tidePick;

  const { data } = await client
    .from("activity_concepts")
    .select(cols)
    .eq("family_id", familyId)
    .eq("energy_impact", "charge")
    .limit(50);
  const rows = (data ?? []) as Array<{
    id: string;
    concept_id: string | null;
    label: string | null;
    symbol: string | null;
    energy_delta: number | null;
    min_duration_seconds: number | null;
  }>;
  const best = rows
    .map((row) => ({
      id: row.id,
      conceptKey: (row.concept_id ?? "").toString(),
      label: (row.label ?? "").toString(),
      symbol: row.symbol,
      delta: row.energy_delta ?? 9,
      minDurationSeconds: row.min_duration_seconds,
    }))
    .filter((row) => row.conceptKey && row.label && row.delta > 0)
    .sort((a, b) => b.delta - a.delta)[0];
  return best ?? null;
}

export async function relieveDay(
  accessToken: string,
  planDate: string,
  opts: { lighter?: boolean } = {},
): Promise<DayReliefResult> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const state = await getEnergyLedgerStateAsService(admin.familyId, planDate);

  // Flags the ledger state does not carry: a fixed clock time or a pinned row
  // must survive relief even when it is the heaviest drain of the day.
  const client = supabaseAdmin as any;
  const { data: flagRows } = await client
    .from("planned_day_items")
    .select("id, end_time, estimated_duration_minutes, start_time_is_fixed, is_locked")
    .eq("family_id", admin.familyId)
    .in(
      "id",
      state.items.map((item) => item.id),
    );
  const flags = new Map(
    ((flagRows ?? []) as any[]).map((row) => [row.id as string, row]),
  );

  const items: RelieveItem[] = state.items.map((item) => {
    const flag = flags.get(item.id);
    return {
      id: item.id,
      parentId: item.parentId ?? null,
      isRoutine: item.isRoutine === true,
      label: item.label,
      startTime: item.startTime,
      completedAt: item.completedAt,
      vetoedAt: item.vetoedAt ?? null,
      // `delta` is already the effective booked cost of this row.
      energyDelta: item.delta,
      endTime: flag?.end_time ?? null,
      estimatedDurationMinutes: flag?.estimated_duration_minutes ?? undefined,
      startTimeIsFixed: flag?.start_time_is_fixed ?? null,
      isLocked: flag?.is_locked ?? null,
    };
  });

  const recovery = await findRecoveryConcept(admin.familyId);
  const isToday = planDate === elijaDayKey();

  const plan = planDayRelief({
    startCharge: state.startCharge,
    anchor:
      state.manualSetAt && state.manualLevel != null
        ? { charge: state.manualLevel, at: state.manualSetAt }
        : null,
    items,
    // A future day has no past to protect — everything is mutable.
    nowMinutes: isToday ? berlinMinutesOfDay() : 0,
    recoveryDelta: recovery?.delta ?? 0,
    // "Ebbe morgen": yesterday's afterglow bill raises the headroom by the
    // same amount, so a lighter day actually gets lighter.
    target: opts.lighter
      ? ENERGY_FLOOR + 8 + Math.min(30, state.tide?.carryPenalty ?? 0)
      : undefined,
  });

  let removed = 0;
  for (const id of plan.removeIds) {
    try {
      await removePlannedItem(accessToken, id, { reason: "energy_relief", skipSuppression: true });
      removed += 1;
    } catch {
      // A locked day or a row that vanished meanwhile must not abort the rest.
    }
  }

  let recoveryAdded = 0;
  if (recovery && plan.recoveryCount > 0) {
    for (let index = 0; index < plan.recoveryCount; index += 1) {
      try {
        await addPlannedItem(accessToken, {
          planDate,
          conceptKey: recovery.conceptKey,
          label: recovery.label,
          symbol: recovery.symbol ?? "□",
          minDurationSeconds: recovery.minDurationSeconds ?? 0,
        });
        recoveryAdded += 1;
      } catch {
        break;
      }
    }
  }

  return {
    ok: true,
    removed,
    recoveryAdded,
    forecastBefore: plan.forecastBefore,
    forecastAfter: plan.forecastAfter,
    reachedTarget: plan.reachedTarget,
  };
}
