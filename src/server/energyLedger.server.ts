import { fetchAllRows } from "@/server/fetchAllRows";
import { AFTER_BATTERY_EMOJI, START_FEEL_EMOJI, isAfterBattery, isStartFeel, resolveTwoAxis, transitionCostFor, type AfterBattery, type StartFeel } from "@elija-os/core/energy/twoAxisModel";
/**
 * Energy Ledger server logic.
 *
 * Reads the signals that already exist (logbook ratings, activity
 * energy_impact/cognitive_load, optional Apple Health readiness) and returns
 * the account state for a day: morning charge, current charge, and the
 * forward projection over the remaining items.
 *
 * All writes are scoped to the verified admin family.
 */

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { loadDailyHealthContext } from "@/lib/health/dailyHealthContext.server";
import { computeMorningReadiness } from "@/lib/health/morningReadiness";
import { deriveMoodRating } from "@elija-os/core/autolog/sleepToEnergy";
import { computeDayStartCharge } from "@elija-os/core/energy/dayStartCharge";
import { frozenEnergyForPastRows } from "@elija-os/core/energy/energyFreeze";
import {
  activityEnergyDelta,
  bookedTransitionCost,
  projectAnchoredDayLedger,
  type LedgerItem,
} from "@elija-os/core/energy/ledger";

import {
  isDemandLevel,
  learnAfterglowFactor,
  observedMorningPenalty,
  projectTide,
  tideDelta,
  TIDE,
  TIDE_EPOCH,
  type DemandLevel,
  type TideItem,
} from "@elija-os/core/energy/tide";
import {
  ENERGY_MODEL_V2,
  ENERGY_MODEL_V2_EPOCH,
  ENERGY_STEP_V2_DELTA,
  energyBookingV2,
  energyStepV2FromDelta,
  isAfterglowTendency,
  isEnergyStepV2,
  learnAfterglowFactorV2,
  projectEnergyModelV2,
  type AfterglowTendency,
  type EnergyModelV2Item,
  type EnergyStepV2,
} from "@elija-os/core/energy/energyModelV2";
import { tallyPredictability } from "@elija-os/core/energy/predictability";
import { elijaDayKey } from "@elija-os/core/time/berlinNow";

import { DEMO_SANDBOX_FAMILY_ID } from "@/lib/demo/sandboxPolicy";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import { itemTwoAxisUpdate, type ItemTwoAxisInput } from "./itemTwoAxisUpdate";

/** Talker bookings live in the notification row the sentence already wrote. */
const KID_TALKER_SOURCE = "kid_talker";

type TalkBookingRow = {
  id: string;
  created_at: string;
  body: string | null;
  metadata: Record<string, unknown> | null;
};

/**
 * Active (not undone) Talker bookings of one Elija day, as ledger items.
 * They are already "completed" the moment they are spoken — a sentence cannot
 * be a forecast.
 */
export async function loadTalkBookingItems(
  familyId: string,
  planDate: string,
): Promise<
  Array<
    LedgerItem & {
      conceptId: string | null;
      isTalk: true;
      talkSentence: string | null;
      talkPhraseId: string | null;
    }
  >
> {
  const client = supabaseAdmin as any;
  const from = new Date(`${planDate}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 1);
  const to = new Date(`${planDate}T00:00:00Z`);
  to.setUTCDate(to.getUTCDate() + 2);

  const { data } = await client
    .from("agent_notifications")
    .select("id, created_at, body, metadata")
    .eq("family_id", familyId)
    .gte("created_at", from.toISOString())
    .lt("created_at", to.toISOString())
    .contains("metadata", { source: KID_TALKER_SOURCE })
    .order("created_at", { ascending: true })
    .limit(500);

  const rows = (data ?? []) as TalkBookingRow[];
  return rows
    .filter((row) => {
      const meta = row.metadata ?? {};
      const points = meta["energy_booked_points"];
      if (typeof points !== "number" || points === 0) return false;
      if (meta["energy_undone_at"]) return false;
      return elijaDayKey(new Date(row.created_at)) === planDate;
    })
    .map((row) => {
      const meta = row.metadata ?? {};
      const sentence = (row.body ?? "").replace(/^„|“$/g, "");
      return {
        id: `talk:${row.id}`,
        parentId: null,
        isRoutine: false,
        label: sentence || null,
        startTime: null,
        completedAt: row.created_at,
        vetoedAt: null,
        energyDelta: meta["energy_booked_points"] as number,
        conceptId: null,
        isTalk: true as const,
        talkSentence: sentence || null,
        talkPhraseId: typeof meta["phrase_id"] === "string" ? (meta["phrase_id"] as string) : null,
      };
    });
}

export type EnergyLedgerItem = {
  /** Tide Model demand level of the concept (null = legacy / needs review). */
  demand?: DemandLevel | null;
  energyStepV2?: EnergyStepV2 | null;
  afterglowTendency?: AfterglowTendency | null;
  /** Display only: two-axis emoji pair of the concept. */
  axisEmoji?: string | null;
  /** Hard-start transition cost booked on top of `delta` (≤ 0, 0 = none). */
  transitionCost?: number;
  /** Display only: start feel of the concept, for the transition symbol. */
  startFeel?: StartFeel | null;
  afterBattery?: AfterBattery | null;
  afterglowOverride?: AfterglowTendency | null;
  id: string;
  label: string | null;
  startTime: string | null;
  completedAt: string | null;
  delta: number;
  hasOverride: boolean;
  charge: number;
  isTippingPoint: boolean;
  parentId?: string | null;
  isRoutine?: boolean;
  /** Child veto — the row is protocol only and books zero energy. */
  vetoedAt?: string | null;
  /** Display only: lets the account drawer render the real activity picture. */
  conceptId?: string | null;
  /**
   * A Talker sentence the child booked itself. It rides in the SAME item list
   * as the activities, so charge, forecast, pills and drawer all include it
   * without a second projection.
   */
  isTalk?: boolean;
  /** The sentence the child said — only set on talk rows. */
  talkSentence?: string | null;
  /** Talker phrase id, for the cooldown and for undo. */
  talkPhraseId?: string | null;
};

export type EnergyLedgerState = {
  planDate: string;
  startCharge: number;
  currentCharge: number;
  endCharge: number;
  reasons: string[];
  /** Display-only breakdown of the logbook/health morning value. */
  startComponents?: import("@elija-os/core/energy/dayStartCharge").DayStartComponent[];
  source: "manual" | "logbook" | "logbook_health" | "default";
  manualLevel: number | null;
  /** ISO timestamp of the manual tap — the anchor's "as of" moment. */
  manualSetAt: string | null;
  hasHealthSetup: boolean;
  vitalsExpanded: boolean;
  tippingPointId: string | null;
  tippingPointLabel: string | null;
  items: EnergyLedgerItem[];
  isProjected?: boolean;
  /** Das Gezeiten-Modell — afterglow and review state. */
  tide?: TideState;
};

export type { TideState } from "@/types/tideState";
import type { TideState } from "@/types/tideState";

type TideRow = {
  id: string;
  label?: string | null;
  start_time: string | null;
  activity_concept_id: string | null;
  parent_item_id: string | null;
  is_routine: boolean | null;
  child_vetoed_at?: string | null;
  estimated_duration_minutes?: number | null;
  energy_delta?: number | null;
  energy_step_v2?: string | null;
  afterglow_tendency?: string | null;
  start_feel?: string | null;
  after_battery?: string | null;
  afterglow_override?: string | null;
};
type TideConcept = {
  demand_level: string | null;
  demand_needs_review: boolean | null;
  energy_step_v2?: string | null;
  afterglow_tendency?: string | null;
  energy_model_v2_needs_review?: boolean | null;
};

const minutesOf = (time: string | null | undefined) => {
  if (!time) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export function conceptDemand(concept: TideConcept | undefined): DemandLevel | null {
  if (!concept || concept.demand_needs_review) return null;
  return isDemandLevel(concept.demand_level) ? concept.demand_level : null;
}

/** Leaf rows only: a routine container is the sum of its children. */
export function buildTideItems(
  rows: TideRow[],
  concepts: Map<string, TideConcept>,
  occurrences: Map<string, number>,
): TideItem[] {
  const parents = new Set(rows.map((r) => r.parent_item_id).filter(Boolean));
  const out: TideItem[] = [];
  for (const row of rows) {
    if (row.is_routine && parents.has(row.id)) continue;
    const concept = row.activity_concept_id ? concepts.get(row.activity_concept_id) : undefined;
    const demand = conceptDemand(concept);
    if (!demand) continue;
    out.push({
      id: row.id,
      demand,
      durationMinutes: row.estimated_duration_minutes ?? null,
      startMinutes: minutesOf(row.start_time),
      occurrences30d: row.activity_concept_id ? (occurrences.get(row.activity_concept_id) ?? 0) : null,
      vetoed: !!row.child_vetoed_at,
    });
  }
  return out;
}

function conceptEnergyV2(concept: TideConcept | undefined): {
  step: EnergyStepV2;
  afterglowTendency: AfterglowTendency;
} | null {
  if (!concept || concept.energy_model_v2_needs_review) return null;
  if (!isEnergyStepV2(concept.energy_step_v2)) return null;
  return {
    step: concept.energy_step_v2,
    afterglowTendency: isAfterglowTendency(concept.afterglow_tendency)
      ? concept.afterglow_tendency
      : "none",
  };
}

export function buildEnergyModelV2Items(
  rows: TideRow[],
  concepts: Map<string, TideConcept>,
  occurrences: Map<string, number>,
): EnergyModelV2Item[] {
  const parents = new Set(rows.map((row) => row.parent_item_id).filter(Boolean));
  const items: EnergyModelV2Item[] = [];
  for (const row of rows) {
    if (row.is_routine && parents.has(row.id)) continue;
    const concept = row.activity_concept_id ? concepts.get(row.activity_concept_id) : undefined;
    const conceptValue = conceptEnergyV2(concept);
    const step = isEnergyStepV2(row.energy_step_v2)
      ? row.energy_step_v2
      : conceptValue?.step;
    if (!step) continue;
    items.push({
      id: row.id,
      step,
      afterglowTendency: isAfterglowTendency(row.afterglow_tendency)
        ? row.afterglow_tendency
        : (conceptValue?.afterglowTendency ?? "none"),
      durationMinutes: row.estimated_duration_minutes ?? null,
      occurrences30d: row.activity_concept_id
        ? (occurrences.get(row.activity_concept_id) ?? 0)
        : null,
      vetoed: !!row.child_vetoed_at,
    });
  }
  return items;
}

async function loadDayTide(familyId: string, planDate: string, factor: number) {
  const client = supabaseAdmin as any;
  const { data: day } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!day?.id) return null;
  const { data } = await client
    .from("planned_day_items")
    .select("id, label, start_time, activity_concept_id, parent_item_id, is_routine, child_vetoed_at, estimated_duration_minutes, energy_delta, energy_step_v2, afterglow_tendency, start_feel, after_battery, afterglow_override")
    .eq("planned_day_id", day.id)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  const rows = (data ?? []) as TideRow[];
  const ids = Array.from(new Set(rows.map((r) => r.activity_concept_id).filter(Boolean) as string[]));
  const concepts = new Map<string, TideConcept>();
  if (ids.length) {
    const { data: cs } = await client
      .from("activity_concepts")
      .select("id, demand_level, demand_needs_review, energy_step_v2, afterglow_tendency, energy_model_v2_needs_review")
      .in("id", ids);
    for (const c of (cs ?? []) as any[]) concepts.set(c.id, c);
  }
  // Same inputs as the day's own projection (incl. novelty), so the bill
  // announced last night equals the bill deducted this morning.
  const occurrences = await loadConceptOccurrences(client, familyId, ids, planDate);
  if (planDate >= ENERGY_MODEL_V2_EPOCH) {
    const projection = projectEnergyModelV2({
      startCharge: 100,
      items: buildEnergyModelV2Items(rows, concepts, occurrences),
      afterglowFactor: factor,
    });
    const labels = new Map(rows.map((r) => [r.id, r.label ?? null]));
    const causes = projection.points
      .filter((p) => p.afterglowAdded > 0 && labels.get(p.id))
      .sort((a, b) => b.afterglowAdded - a.afterglowAdded)
      .slice(0, 3)
      .map((p) => ({ label: labels.get(p.id) as string, delta: p.delta, afterglow: p.afterglowAdded }));
    return { ...projection, causes };
  }
  return projectTide({ startCharge: 100, items: buildTideItems(rows, concepts, occurrences), afterglowFactor: factor });
}

/** Novelty input: how often each concept was planned in the 30 days before `planDate`. */
async function loadConceptOccurrences(client: any, familyId: string, conceptIds: string[], planDate: string) {
  const occurrences = new Map<string, number>();
  if (conceptIds.length === 0) return occurrences;
  const { data: seen } = await fetchAllRows((from, to) =>
    client
      .from("planned_day_items")
      .select("id, activity_concept_id")
      .eq("family_id", familyId)
      .in("activity_concept_id", conceptIds)
      .gte("created_at", `${isoMinusDays(planDate, 30)}T00:00:00Z`)
      .lt("created_at", `${planDate}T00:00:00Z`)
      .order("id")
      .range(from, to),
  );
  for (const r of (seen ?? []) as any[]) {
    occurrences.set(r.activity_concept_id, (occurrences.get(r.activity_concept_id) ?? 0) + 1);
  }
  return occurrences;
}

const isoMinusDays = (iso: string, days: number) => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
};

export async function getEnergyLedgerState(
  accessToken: string,
  planDate: string,
): Promise<EnergyLedgerState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  return getEnergyLedgerStateAsService(admin.familyId, planDate);
}

/**
 * Same projection, for callers that already verified the family (planner AI,
 * cron). Never call this from a client-facing path without verifying first.
 */
export async function getEnergyLedgerStateAsService(
  familyId: string,
  planDate: string,
): Promise<EnergyLedgerState> {
  const admin = { familyId };
  const client = supabaseAdmin as any;

  const [dayRes, logbookRes, settingsRes, dayIndexRes] = await Promise.all([
    client
      .from("planned_days")
      .select("id, energy_manual_level, energy_manual_set_at")
      .eq("family_id", admin.familyId)
      .eq("plan_date", planDate)
      .eq("is_deleted", false)
      .maybeSingle(),
    client
      .from("daily_logbook_entries")
      .select("entry_date, sleep_rating, mood_rating")
      .eq("family_id", admin.familyId)
      .gte("entry_date", isoMinusDays(planDate, 4))
      .lte("entry_date", planDate)
      .order("entry_date", { ascending: false }),
    client
      .from("family_settings")
      .select("energy_settings, apple_health_token, afterglow_factor, afterglow_learned_for")
      .eq("family_id", admin.familyId)
      .maybeSingle(),
    client
      .from("day_index")
      .select("has_meltdown")
      .eq("family_id", admin.familyId)
      .eq("day_date", planDate)
      .maybeSingle(),
  ]);
  const hadMeltdown = (dayIndexRes?.data as { has_meltdown?: boolean } | null)?.has_meltdown === true;

  const day = dayRes?.data ?? null;

  const logRows = (logbookRes?.data ?? []) as Array<{
    entry_date: string;
    sleep_rating: number | null;
    mood_rating: number | null;
  }>;
  const todayRow = logRows.find((row) => row.entry_date === planDate) ?? null;
  const history = logRows
    .filter((row) => row.entry_date < planDate)
    .map((row) => ({ sleepRating: row.sleep_rating, moodRating: row.mood_rating }));

  const settings = (settingsRes?.data ?? null) as {
    energy_settings: Record<string, unknown> | null;
    apple_health_token: string | null;
  } | null;
  const hasHealthSetup = !!settings?.apple_health_token;
  const vitalsExpanded = settings?.energy_settings?.["vitalsExpanded"] === true;

  // Apple Health readiness (Beta) — only when the family set it up.
  let readinessScore: number | null = null;
  if (hasHealthSetup) {
    try {
      const ctx = await loadDailyHealthContext(admin.familyId, planDate);
      if (
        ctx.sleep.sleepMinutes != null ||
        ctx.spo2NightAvg != null ||
        ctx.hrvMorningLast != null
      ) {
        readinessScore = computeMorningReadiness({
          sleepMinutes: ctx.sleep.sleepMinutes,
          sleepScore: ctx.sleep.sleepScoreAvg,
          hrvLast: ctx.hrvMorningLast,
          hrvBaseline: ctx.hrvBaseline14d,
        }).score;
      }
    } catch {
      readinessScore = null;
    }
  }

  // Items of the day + their concept fallbacks.
  let rows: Array<{
    id: string;
    label: string | null;
    start_time: string | null;
    completed_at: string | null;
    energy_delta: number | null;
    cognitive_load: number | null;
    activity_concept_id: string | null;
    parent_item_id: string | null;
    is_routine: boolean | null;
    child_vetoed_at?: string | null;
    estimated_duration_minutes?: number | null;
    energy_step_v2?: string | null;
    afterglow_tendency?: string | null;
    start_feel?: string | null;
    after_battery?: string | null;
    afterglow_override?: string | null;
  }> = [];
  if (day?.id) {
    const { data } = await client
      .from("planned_day_items")
      .select(
        "id, label, start_time, completed_at, energy_delta, cognitive_load, activity_concept_id, parent_item_id, is_routine, child_vetoed_at, position, estimated_duration_minutes, energy_step_v2, afterglow_tendency, start_feel, after_battery, afterglow_override",
      )
      .eq("planned_day_id", day.id)
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .order("position", { ascending: true });
    // Veto tombstones ride along so the row chips exist for the protocol view.
    // They book ZERO energy (see `bookedEnergyDelta`), they are only listed.
    const { data: vetoed } = await client
      .from("planned_day_items")
      .select(
        "id, label, start_time, completed_at, energy_delta, cognitive_load, activity_concept_id, parent_item_id, is_routine, child_vetoed_at, position, estimated_duration_minutes, energy_step_v2, afterglow_tendency, start_feel, after_battery, afterglow_override",
      )
      .eq("planned_day_id", day.id)
      .eq("family_id", admin.familyId)
      .eq("is_deleted", true)
      .not("child_vetoed_at", "is", null)
      .order("position", { ascending: true });
    rows = [...((data ?? []) as typeof rows), ...((vetoed ?? []) as typeof rows)].sort(
      (a: any, b: any) => (a.position ?? 0) - (b.position ?? 0),
    );
  }

  const conceptIds = Array.from(
    new Set(rows.map((row) => row.activity_concept_id).filter(Boolean) as string[]),
  );
  const concepts = new Map<
    string,
    {
      energy_delta: number | null;
      energy_impact: string | null;
      cognitive_load_int: number | null;
      demand_level: string | null;
      demand_needs_review: boolean | null;
      energy_step_v2: string | null;
      afterglow_tendency: string | null;
      energy_model_v2_needs_review: boolean | null;
      start_feel?: string | null;
      after_battery?: string | null;
    }
  >();
  let occurrences = new Map<string, number>();
  if (conceptIds.length > 0) {
    const { data } = await client
      .from("activity_concepts")
      .select("id, energy_delta, energy_impact, cognitive_load_int, demand_level, demand_needs_review, energy_step_v2, afterglow_tendency, energy_model_v2_needs_review, start_feel, after_battery")
      .in("id", conceptIds);
    for (const concept of (data ?? []) as any[]) {
      concepts.set(concept.id, concept);
    }
    // Novelty: an unknown script (seen < 2× in 30 days) demands one level more.
    occurrences = await loadConceptOccurrences(client, admin.familyId, conceptIds, planDate);
  }
  const tideActive = planDate >= TIDE_EPOCH;
  const modelV2Active = planDate >= ENERGY_MODEL_V2_EPOCH;

  const talkItems = await loadTalkBookingItems(admin.familyId, planDate);

  const ledgerItems: Array<
    LedgerItem & {
      conceptId: string | null;
      isTalk?: boolean;
      talkSentence?: string | null;
      talkPhraseId?: string | null;
      demand?: DemandLevel | null;
      energyStepV2?: EnergyStepV2 | null;
      afterglowTendency?: AfterglowTendency | null;
      hasItemOverride?: boolean;
      axisEmoji?: string | null;
      startFeel?: StartFeel | null;
      afterBattery?: AfterBattery | null;
      afterglowOverride?: AfterglowTendency | null;
    }
  > = rows.map((row) => {
    const concept = row.activity_concept_id ? concepts.get(row.activity_concept_id) : undefined;
    // Precedence after v2 epoch: day override > v2 concept > Tide > legacy.
    const v2 = modelV2Active ? conceptEnergyV2(concept) : null;
    const energyStepV2 = isEnergyStepV2(row.energy_step_v2) ? row.energy_step_v2 : v2?.step ?? null;
    const afterglowTendency = isAfterglowTendency(row.afterglow_tendency)
      ? row.afterglow_tendency
      : v2?.afterglowTendency ?? null;
    const demand = tideActive && !modelV2Active ? conceptDemand(concept) : null;
    const v2Delta = energyStepV2 && row.energy_delta == null
      ? energyBookingV2({
          step: energyStepV2,
          durationMinutes: row.estimated_duration_minutes ?? null,
          occurrences30d: row.activity_concept_id ? (occurrences.get(row.activity_concept_id) ?? 0) : null,
        })
      : null;
    const tide =
      demand && row.energy_delta == null
        ? tideDelta({
            demand,
            durationMinutes: row.estimated_duration_minutes ?? null,
            occurrences30d: row.activity_concept_id ? (occurrences.get(row.activity_concept_id) ?? 0) : null,
          })
        : null;
    const override = row.energy_delta ?? v2Delta ?? tide ?? concept?.energy_delta ?? null;
    return {
      demand,
      energyStepV2,
      afterglowTendency,
      startFeel: isStartFeel(row.start_feel) ? row.start_feel : isStartFeel(concept?.start_feel) ? concept.start_feel : null,
      afterBattery: isAfterBattery(row.after_battery) ? row.after_battery : isAfterBattery(concept?.after_battery) ? concept.after_battery : null,
      afterglowOverride: isAfterglowTendency(row.afterglow_override) ? row.afterglow_override : null,
      transitionCost:
        row.is_routine === true ? 0 : transitionCostFor(isStartFeel(row.start_feel) ? row.start_feel : isStartFeel(concept?.start_feel) ? concept.start_feel : null, planDate),
      axisEmoji:
        modelV2Active && row.energy_step_v2 == null && isStartFeel(concept?.start_feel) && isAfterBattery(concept?.after_battery)
          ? `${START_FEEL_EMOJI[concept.start_feel as StartFeel]}→${AFTER_BATTERY_EMOJI[concept.after_battery as AfterBattery]}`
          : null,
      hasItemOverride:
        row.energy_delta != null ||
        row.energy_step_v2 != null ||
        (!energyStepV2 && !demand && concept?.energy_delta != null),
      id: row.id,
      conceptId: row.activity_concept_id ?? null,
      parentId: row.parent_item_id,
      isRoutine: row.is_routine === true,
      label: row.label,
      startTime: row.start_time,
      completedAt: row.completed_at,
      vetoedAt: row.child_vetoed_at ?? null,
      energyDelta: override,
      energyImpact: (concept?.energy_impact ?? null) as LedgerItem["energyImpact"],
      cognitiveLoad: (row.cognitive_load ?? concept?.cognitive_load_int ?? null) as
        | 1
        | 2
        | 3
        | null,
    };
  });

  // The child's sentences book on the same account as the cards.
  ledgerItems.push(...talkItems);

  /* Mood is not a column the family has to fill in any more: an explicit
   * logbook mood always wins, otherwise the day itself says how it went
   * (finished cards vs. refusals vs. a tagged meltdown). Parents correct it
   * with a tap on the start-energy pill, which writes a manual level. */
  const planRowCount = rows.filter((row) => !row.parent_item_id).length;
  const derivedMood =
    todayRow?.mood_rating ??
    deriveMoodRating({
      plannedCount: planRowCount,
      completedCount: rows.filter((row) => !row.parent_item_id && row.completed_at).length,
      vetoCount: rows.filter((row) => row.child_vetoed_at).length,
      hadMeltdown,
    });

  const start = computeDayStartCharge({
    today: {
      sleepRating: todayRow?.sleep_rating ?? null,
      moodRating: derivedMood,
    },
    history,
    readinessScore,
    // A tap WITH a timestamp is a real-time observation, not a morning value —
    // it feeds the anchor below instead of the start charge.
    manualLevel: day?.energy_manual_set_at ? null : (day?.energy_manual_level ?? null),
  });

  // ---- Das Gezeiten-Modell: yesterday's bill, today's afterglow, learning.
  const defaultFactor = modelV2Active ? ENERGY_MODEL_V2.defaultAfterglowFactor : TIDE.defaultAfterglowFactor;
  const storedFactor = Number((settings as any)?.afterglow_factor ?? defaultFactor);
  let afterglowFactor = Number.isFinite(storedFactor) ? storedFactor : defaultFactor;
  let carryPenalty = 0;
  let carryCauses: Array<{ label: string; delta: number; afterglow: number }> = [];
  let carryApplied = false;
  let learnedFrom: number | null = null;
  if (tideActive) {
    const yesterday = await loadDayTide(admin.familyId, isoMinusDays(planDate, 1), afterglowFactor).catch(
      () => null,
    );
    carryPenalty = yesterday?.morningPenalty ?? 0;
    carryCauses = yesterday && "causes" in yesterday ? (yesterday.causes as typeof carryCauses) : [];
    const isToday = planDate === elijaDayKey();
    const learnedFor = (settings as any)?.afterglow_learned_for ?? null;
    const hasMorningSignal = todayRow?.sleep_rating != null || todayRow?.mood_rating != null;
    if (isToday && learnedFor !== planDate && carryPenalty > 0 && hasMorningSignal && start.source !== "manual") {
      const observed = observedMorningPenalty(start.charge);
      if (observed != null) {
        const next = modelV2Active
          ? learnAfterglowFactorV2({ current: afterglowFactor, predictedPenalty: carryPenalty, observedPenalty: observed })
          : learnAfterglowFactor({ current: afterglowFactor, predictedPenalty: carryPenalty, observedPenalty: observed });
        if (next !== afterglowFactor) learnedFrom = afterglowFactor;
        afterglowFactor = next;
        await client
          .from("family_settings")
          .update({ afterglow_factor: next, afterglow_learned_for: planDate })
          .eq("family_id", admin.familyId);
      }
    }
    if (carryPenalty > 0 && start.source !== "manual") {
      start.charge = Math.max(0, start.charge - carryPenalty);
      carryApplied = true;
      start.reasons = ["afterglow_carry", ...start.reasons.filter((r) => r !== "no_signals")];
    }
  }
  // Predictability: same-day spontaneous changes (adds, removals, reorders,
  // refusals) cost a little; a day that ran on plan earns a small bonus.
  let spontaneousChanges = 0;
  let hadCompletion = false;
  if (tideActive && day?.id) {
    const { data: flow } = await client
      .from("day_flow_events")
      .select("event_type, occurred_at")
      .eq("family_id", admin.familyId)
      .eq("planned_day_id", day.id)
      .gte("occurred_at", `${planDate}T00:00:00Z`)
      .order("occurred_at", { ascending: true })
      .limit(2000);
    const tally = tallyPredictability(((flow ?? []) as Array<{ event_type: string }>).map((e) => e.event_type));
    spontaneousChanges = tally.spontaneousChanges;
    hadCompletion = tally.started;
  }
  const todayTide = modelV2Active
    ? projectEnergyModelV2({
        startCharge: 100,
        items: buildEnergyModelV2Items(rows, concepts, occurrences),
        afterglowFactor,
      })
    : tideActive
      ? projectTide({
        startCharge: 100,
        items: buildTideItems(rows, concepts, occurrences),
        afterglowFactor,
        onPlan: hadCompletion && spontaneousChanges === 0,
        spontaneousChanges,
        })
      : null;
  let reviewConcepts: TideState["reviewConcepts"] = [];
  if (tideActive) {
    const { data: review } = await client
      .from("activity_concepts")
      .select("id, label, energy_delta, energy_step_v2, afterglow_tendency, start_feel, after_battery, afterglow_override, two_axis_review_reason")
      .eq("family_id", admin.familyId)
      .or(
        modelV2Active
          ? "energy_model_v2_needs_review.eq.true,energy_step_v2.is.null,afterglow_tendency.is.null"
          : "demand_needs_review.eq.true,demand_level.is.null",
      )
      .eq("is_deleted", false)
      .order("label", { ascending: true })
      .limit(300);
    reviewConcepts = ((review ?? []) as any[])
      .filter((r) => r.label)
      .map((r) => modelV2Active ? ({
        id: r.id as string,
        label: r.label as string,
        step: (r.energy_step_v2 ?? null) as TideState["reviewConcepts"][number]["step"],
        afterglowTendency: (r.afterglow_tendency ?? null) as TideState["reviewConcepts"][number]["afterglowTendency"],
        legacyDelta: typeof r.energy_delta === "number" ? r.energy_delta : null,
        startFeel: isStartFeel(r.start_feel) ? r.start_feel : null,
        afterBattery: isAfterBattery(r.after_battery) ? r.after_battery : null,
        afterglowOverride: isAfterglowTendency(r.afterglow_override) ? r.afterglow_override : null,
        reason: typeof r.two_axis_review_reason === "string" ? r.two_axis_review_reason : null,
      }) : ({ id: r.id as string, label: r.label as string }));
  }

  const forecast = projectAnchoredDayLedger({
    startCharge: start.charge,
    anchor:
      day?.energy_manual_set_at && day?.energy_manual_level != null
        ? { charge: day.energy_manual_level as number, at: day.energy_manual_set_at as string }
        : null,
    items: ledgerItems,
  });
  const forecastById = new Map(forecast.points.map((point) => [point.id, point]));

  const items: EnergyLedgerItem[] = ledgerItems.map((item) => {
    const point = forecastById.get(item.id);
    return {
      id: item.id,
      label: item.label ?? null,
      startTime: item.startTime ?? null,
      completedAt: item.completedAt ?? null,
      delta: activityEnergyDelta(item),
      transitionCost: bookedTransitionCost(item),
      startFeel: item.startFeel ?? null,
      afterBattery: item.afterBattery ?? null,
      afterglowOverride: item.afterglowOverride ?? null,
      hasOverride: item.isTalk ? item.energyDelta != null : item.hasItemOverride === true,
      demand: item.demand ?? null,
      energyStepV2: item.energyStepV2 ?? null,
      afterglowTendency: item.afterglowTendency ?? null,
      charge: point?.charge ?? forecast.currentCharge,
      isTippingPoint: point?.isTippingPoint ?? false,
      parentId: item.parentId ?? null,
      isRoutine: item.isRoutine === true,
      vetoedAt: item.vetoedAt ?? null,
      conceptId: item.conceptId ?? null,
      isTalk: item.isTalk === true,
      talkSentence: item.talkSentence ?? null,
      talkPhraseId: item.talkPhraseId ?? null,
      axisEmoji: item.axisEmoji ?? null,
    };
  });

  return {
    planDate,
    startCharge: start.charge,
    currentCharge: forecast.currentCharge,
    endCharge: forecast.endCharge,
    reasons: start.reasons,
    startComponents: start.components ?? [],
    source: start.source,
    manualLevel: day?.energy_manual_level ?? null,
    manualSetAt: (day?.energy_manual_set_at as string | null) ?? null,
    hasHealthSetup,
    vitalsExpanded,
    tippingPointId: forecast.tippingPointId,
    tippingPointLabel: items.find((item) => item.id === forecast.tippingPointId)?.label ?? null,
    items,
    isProjected: false,
    tide: todayTide
      ? {
          afterglow: todayTide.afterglow,
          morningPenaltyTomorrow: todayTide.morningPenalty,
          carryPenalty,
          carryApplied,
          carryFromDate: isoMinusDays(planDate, 1),
          carryCauses,
          overheatLabel: "overheatId" in todayTide && todayTide.overheatId
            ? (rows.find((r) => r.id === todayTide.overheatId)?.label ?? null)
            : null,
          afterglowFactor,
          learnedFrom,
          reviewConcepts,
        }
      : undefined,
  };
}

/** Parent/kid tap on a segment — or reset back to the computed value. */
/**
 * Correct the MORNING start charge instead of the "now" anchor.
 *
 * Same column, different semantics: an anchor carries `energy_manual_set_at`
 * ("this much energy right now"), a start correction leaves it NULL so the
 * whole day is recomputed from the corrected morning value.
 */
export async function setEnergyStartLevel(
  accessToken: string,
  planDate: string,
  level: number | null,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: day } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!day?.id) return { ok: false as const, reason: "no-day" as const };
  await client
    .from("planned_days")
    .update({ energy_manual_level: level, energy_manual_set_at: null })
    .eq("id", day.id)
    .eq("family_id", admin.familyId);
  return { ok: true as const };
}

export async function setEnergyManualLevel(
  accessToken: string,
  planDate: string,
  level: number | null,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: day } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!day?.id) return { ok: false as const, reason: "no-day" as const };
  await client
    .from("planned_days")
    .update({
      energy_manual_level: level,
      energy_manual_set_at: level == null ? null : new Date().toISOString(),
    })
    .eq("id", day.id)
    .eq("family_id", admin.familyId);
  return { ok: true as const };
}

/** Override the energy cost of one planned item. */
export async function setItemEnergyDelta(
  accessToken: string,
  itemId: string,
  delta: number | null,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  await client
    .from("planned_day_items")
    .update({ energy_delta: delta })
    .eq("id", itemId)
    .eq("family_id", admin.familyId);
  return { ok: true as const };
}

/** Store both independent v2 observations on a one-off planned item. */
export async function setItemEnergyModelV2(
  accessToken: string,
  itemId: string,
  input: ItemTwoAxisInput,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("planned_day_items")
    .update(itemTwoAxisUpdate(input))
    .eq("id", itemId)
    .eq("family_id", admin.familyId)
    .is("completed_at", null)
    .is("child_vetoed_at", null)
    .select("id")
    .maybeSingle();
  return data?.id ? { ok: true as const } : { ok: false as const, reason: "locked" as const };
}

/** Override the default energy cost of an activity concept. */
export async function setConceptEnergyDelta(
  accessToken: string,
  conceptId: string,
  delta: number | null,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  // The planner carries the human-readable concept KEY, the workbench the uuid.
  // Accept either so one energy edit always lands on the concept default.
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(conceptId);
  const { data: concept } = await client
    .from("activity_concepts")
    .select("id, energy_delta")
    .eq(isUuid ? "id" : "concept_key", conceptId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (!concept?.id) return { ok: true as const };

  /*
   * NEVER REWRITE THE PAST. A new energy value is a statement about from now
   * on. Rows that already happened (finished or vetoed) inherit their value
   * from the concept, so before the default moves we stamp the value they were
   * booked with onto those rows. Their history stays exactly as it was; only
   * open and future rows follow the new default.
   */
  const frozen = frozenEnergyForPastRows(concept.energy_delta, delta);
  if (frozen != null) {
    await client
      .from("planned_day_items")
      .update({ energy_delta: frozen })
      .eq("family_id", admin.familyId)
      .eq("activity_concept_id", concept.id)
      .is("energy_delta", null)
      .or("completed_at.not.is.null,child_vetoed_at.not.is.null");
  }

  await client
    .from("activity_concepts")
    .update({ energy_delta: delta })
    .eq("id", concept.id)
    .eq("family_id", admin.familyId);
  return { ok: true as const };
}

/**
 * Tide Model: "Was macht das mit {{childName}}?" — one value per activity.
 * Past rows keep what they were booked with (stamped before the move).
 */
export async function setConceptDemandLevel(
  accessToken: string,
  conceptId: string,
  demand: DemandLevel,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  // The public sandbox shows the curated Tide levels; visitors cannot move them.
  if (admin.familyId === DEMO_SANDBOX_FAMILY_ID) return { ok: true as const };
  const client = supabaseAdmin as any;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(conceptId);
  const { data: concept } = await client
    .from("activity_concepts")
    .select("id, energy_delta, demand_level, demand_needs_review")
    .eq(isUuid ? "id" : "concept_key", conceptId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (!concept?.id) return { ok: false as const, reason: "not-found" as const };

  const { data: past } = await client
    .from("planned_day_items")
    .select("id, estimated_duration_minutes")
    .eq("family_id", admin.familyId)
    .eq("activity_concept_id", concept.id)
    .is("energy_delta", null)
    .or("completed_at.not.is.null,child_vetoed_at.not.is.null")
    .limit(500);
  const oldDemand = conceptDemand(concept);
  for (const row of (past ?? []) as any[]) {
    const frozen = oldDemand
      ? tideDelta({ demand: oldDemand, durationMinutes: row.estimated_duration_minutes })
      : concept.energy_delta;
    if (frozen == null) continue;
    await client.from("planned_day_items").update({ energy_delta: frozen }).eq("id", row.id).eq("family_id", admin.familyId);
  }

  await client
    .from("activity_concepts")
    .update({ demand_level: demand, demand_needs_review: false })
    .eq("id", concept.id)
    .eq("family_id", admin.familyId);
  return { ok: true as const };
}

/** Energy model v2: one explicit value for today and one independent tendency for tomorrow. */
export async function setConceptEnergyModelV2(
  accessToken: string,
  conceptId: string,
  step: EnergyStepV2,
  afterglowTendency: AfterglowTendency,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (admin.familyId === DEMO_SANDBOX_FAMILY_ID) return { ok: true as const };
  const client = supabaseAdmin as any;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(conceptId);
  const { data: concept } = await client
    .from("activity_concepts")
    .select("id, energy_delta, energy_step_v2, afterglow_tendency")
    .eq(isUuid ? "id" : "concept_key", conceptId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (!concept?.id) return { ok: false as const, reason: "not-found" as const };

  const { data: past } = await client
    .from("planned_day_items")
    .select("id, estimated_duration_minutes, energy_delta, energy_step_v2, afterglow_tendency")
    .eq("family_id", admin.familyId)
    .eq("activity_concept_id", concept.id)
    .is("energy_delta", null)
    .or("completed_at.not.is.null,child_vetoed_at.not.is.null")
    .limit(500);
  const previousStep = isEnergyStepV2(concept.energy_step_v2)
    ? concept.energy_step_v2
    : energyStepV2FromDelta(concept.energy_delta ?? 0);
  const previousAfterglow = isAfterglowTendency(concept.afterglow_tendency)
    ? concept.afterglow_tendency
    : "none";
  for (const row of (past ?? []) as any[]) {
    await client
      .from("planned_day_items")
      .update({
        energy_step_v2: isEnergyStepV2(row.energy_step_v2) ? row.energy_step_v2 : previousStep,
        afterglow_tendency: isAfterglowTendency(row.afterglow_tendency)
          ? row.afterglow_tendency
          : previousAfterglow,
      })
      .eq("id", row.id)
      .eq("family_id", admin.familyId);
  }

  await client
    .from("activity_concepts")
    .update({
      energy_step_v2: step,
      afterglow_tendency: afterglowTendency,
      energy_model_v2_needs_review: false,
      energy_delta: ENERGY_STEP_V2_DELTA[step],
      energy_impact: step.startsWith("charge") ? "charge" : step.startsWith("drain") ? "drain" : "neutral",
    })
    .eq("id", concept.id)
    .eq("family_id", admin.familyId);
  return { ok: true as const };
}

/**
 * Two-axis confirmation from the review list: freezes past items through the
 * v2 setter, then stores both answers (the DB trigger derives step + afterglow).
 * Founder + `allFamilies` reuses the standard propagation path.
 */
export async function setConceptTwoAxis(
  accessToken: string,
  conceptId: string,
  input: {
    startFeel: StartFeel;
    afterBattery: AfterBattery;
    afterglowOverride: AfterglowTendency | null;
    allFamilies?: boolean;
  },
) {
  const result = resolveTwoAxis({
    feel: input.startFeel,
    battery: input.afterBattery,
    afterglowOverride: input.afterglowOverride,
  });
  const saved = await setConceptEnergyModelV2(accessToken, conceptId, result.step, result.afterglow);
  if (!saved.ok) return saved;
  const admin = await getVerifiedAdminFamily(accessToken);
  if (admin.familyId === DEMO_SANDBOX_FAMILY_ID) return { ok: true as const };
  const client = supabaseAdmin as any;
  const { data: row } = await client
    .from("activity_concepts")
    .update({
      start_feel: input.startFeel,
      after_battery: input.afterBattery,
      afterglow_override: input.afterglowOverride,
      energy_model_v2_needs_review: false,
    })
    .eq("id", conceptId)
    .eq("family_id", admin.familyId)
    .select("id")
    .maybeSingle();
  if (input.allFamilies && (admin as any).isFounder && row?.id) {
    const { propagateCanonicalConceptEdit } = await import("./conceptScope.server");
    await propagateCanonicalConceptEdit(accessToken, row.id).catch(() => null);
  }
  return { ok: true as const };
}

/** Persist the "vitals panel expanded" preference per family. */
export async function setEnergyVitalsExpanded(accessToken: string, expanded: boolean) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: row } = await client
    .from("family_settings")
    .select("id, energy_settings")
    .eq("family_id", admin.familyId)
    .maybeSingle();
  const next = {
    ...((row?.energy_settings ?? {}) as Record<string, unknown>),
    vitalsExpanded: expanded,
  };
  if (row?.id) {
    await client.from("family_settings").update({ energy_settings: next }).eq("id", row.id);
  } else {
    await client
      .from("family_settings")
      .insert({ family_id: admin.familyId, energy_settings: next });
  }
  return { ok: true as const, vitalsExpanded: expanded };
}

/**
 * Parent correction: take ONE Talker booking back.
 *
 * Deliberately not a delete — the sentence stays in the protocol, only its
 * energy weight is released (`energy_undone_at`). Hiding a message ("X") and
 * undoing a booking remain two different acts.
 */
export async function undoTalkEnergyBooking(
  accessToken: string,
  notificationId: string,
): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: row } = await client
    .from("agent_notifications")
    .select("id, family_id, metadata")
    .eq("id", notificationId)
    .eq("family_id", admin.familyId)
    .maybeSingle();
  if (!row?.id) return { ok: true };
  const metadata = { ...((row.metadata ?? {}) as Record<string, unknown>) };
  if (metadata["energy_undone_at"]) return { ok: true };
  metadata["energy_undone_at"] = new Date().toISOString();
  const { error } = await client
    .from("agent_notifications")
    .update({ metadata })
    .eq("id", notificationId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(error.message);
  return { ok: true };
}
