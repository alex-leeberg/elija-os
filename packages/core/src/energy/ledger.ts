/**
 * Energy ledger projection — the "accountant" math behind the segment bar.
 *
 * Takes the current charge plus the remaining planned items and projects the
 * account forward, marking the first item that pushes the child below the
 * safety floor (2 of 6 segments ≈ 34 %).
 *
 * Pure + React-free; tested in ledger.test.ts.
 */

import { effectiveEnergyDelta, type CognitiveLoadField, type EnergyImpactField } from "./impactScale";
import { ENERGY_MODEL_V2 } from "./energyModelV2";

export const ENERGY_SEGMENTS = 6;
/** Below this the day is considered unrealistic without a replan. */
export const ENERGY_FLOOR = ENERGY_MODEL_V2.criticalFloor;

export type LedgerItem = {
  id: string;
  parentId?: string | null;
  isRoutine?: boolean;
  label?: string | null;
  startTime?: string | null;
  completedAt?: string | null;
  /**
   * Child veto: the planned load NEVER happened, so it must not be booked —
   * not as history, not as forecast. The row still exists (the live plan is a
   * protocol) but its energy weight is exactly zero.
   */
  vetoedAt?: string | null;
  energyDelta?: number | null;
  /**
   * Hard-start transition cost (≤ 0) booked on top of the activity itself,
   * see `transitionCostFor`. Same veto rule: a vetoed row books nothing.
   */
  transitionCost?: number | null;
  energyImpact?: EnergyImpactField;
  cognitiveLoad?: CognitiveLoadField;
};

/** Signed cost that the account actually books for an item. */
export function bookedEnergyDelta(item: LedgerItem): number {
  if (item.vetoedAt) return 0;
  return effectiveEnergyDelta(item) + bookedTransitionCost(item);
}

/** The activity's own booking, without the hard-start transition cost. */
export function activityEnergyDelta(item: LedgerItem): number {
  if (item.vetoedAt) return 0;
  return effectiveEnergyDelta(item);
}

/** Transition cost actually booked (0 for vetoed rows and routine containers). */
export function bookedTransitionCost(item: LedgerItem): number {
  if (item.vetoedAt || item.isRoutine) return 0;
  const cost = item.transitionCost;
  return typeof cost === "number" && Number.isFinite(cost) ? Math.min(0, Math.round(cost)) : 0;
}


export type LedgerPoint = {
  id: string;
  label: string | null;
  startTime: string | null;
  delta: number;
  /** Projected charge AFTER this item. */
  charge: number;
  /** True for the first item that crosses the floor. */
  isTippingPoint: boolean;
};

export type LedgerProjection = {
  startCharge: number;
  endCharge: number;
  points: LedgerPoint[];
  tippingPointId: string | null;
  /** Total signed cost of the projected items. */
  netDelta: number;
};

export type DayLedgerProjection = LedgerProjection & {
  currentCharge: number;
};

const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** How many of the 6 segments are lit for a 0..100 charge (0..6). */
export function chargeToSegments(charge: number): number {
  const value = clamp(charge);
  if (value <= 0) return 0;
  return Math.max(1, Math.min(ENERGY_SEGMENTS, Math.ceil((value / 100) * ENERGY_SEGMENTS)));
}

/**
 * Charge that a tapped segment (1..6) represents.
 *
 * FLOOR, not round: `chargeToSegments` lights a segment as soon as the charge
 * enters it (`ceil`), so a rounded 67 % for segment 4 lit FIVE segments and
 * tapping the fourth segment visibly jumped to the fifth. Flooring keeps the
 * round-trip exact for all six segments (16/33/50/66/83/100).
 */
export function segmentToCharge(segment: number): number {
  const index = Math.max(1, Math.min(ENERGY_SEGMENTS, Math.round(segment)));
  if (index === ENERGY_SEGMENTS) return 100;
  return Math.floor((index / ENERGY_SEGMENTS) * 100);
}


export function projectLedger(startCharge: number, items: LedgerItem[]): LedgerProjection {
  let charge = clamp(startCharge);
  let tippingPointId: string | null = null;
  let netDelta = 0;

  const points: LedgerPoint[] = items.map((item) => {
    const delta = bookedEnergyDelta(item);
    netDelta += delta;
    const previous = charge;
    charge = clamp(charge + delta);
    const crosses = previous >= ENERGY_FLOOR && charge < ENERGY_FLOOR;
    const isTippingPoint = crosses && tippingPointId === null;
    if (isTippingPoint) tippingPointId = item.id;
    return {
      id: item.id,
      label: item.label ?? null,
      startTime: item.startTime ?? null,
      delta,
      charge,
      isTippingPoint,
    };
  });

  return {
    startCharge: clamp(startCharge),
    endCharge: charge,
    points,
    tippingPointId,
    netDelta,
  };
}

/**
 * Current charge during the day: start charge minus everything already
 * completed. Remaining (uncompleted) items are the forecast.
 */
export function splitLedger(
  startCharge: number,
  items: LedgerItem[],
): { current: number; remaining: LedgerItem[]; done: LedgerItem[] } {
  const done = items.filter((item) => !!item.completedAt);
  const remaining = items.filter((item) => !item.completedAt);
  const current = projectLedger(startCharge, done).endCharge;
  return { current, remaining, done };
}

/**
 * Project a planner tree without charging routine containers in addition to
 * their executable children. Routine points are aliases for the aggregate of
 * their children, so a collapsed routine still has one accurate scroll target.
 */
export function projectDayLedger(startCharge: number, items: LedgerItem[]): DayLedgerProjection {
  const executable = items.filter((item) => !item.isRoutine);
  const { current, remaining, done } = splitLedger(startCharge, executable);
  const completed = projectLedger(startCharge, done);
  const forecast = projectLedger(current, remaining);
  const pointById = new Map(
    [...completed.points, ...forecast.points].map((point) => [point.id, point]),
  );

  const points = items.map<LedgerPoint>((item) => {
    const direct = pointById.get(item.id);
    if (direct) return direct;

    const children = items.filter(
      (candidate) => candidate.parentId === item.id && !candidate.isRoutine,
    );
    const childPoints = children
      .map((child) => pointById.get(child.id))
      .filter((point): point is LedgerPoint => point != null);
    const last = childPoints.at(-1);

    return {
      id: item.id,
      label: item.label ?? null,
      startTime: item.startTime ?? null,
      delta: children.reduce((sum, child) => sum + bookedEnergyDelta(child), 0),
      charge: last?.charge ?? current,
      isTippingPoint: childPoints.some((point) => point.isTippingPoint),
    };
  });

  return {
    startCharge: clamp(startCharge),
    currentCharge: current,
    endCharge: forecast.endCharge,
    points,
    tippingPointId: forecast.tippingPointId,
    netDelta: completed.netDelta + forecast.netDelta,
  };
}

/** Reproject only the open part of a day after a manual current-charge tap. */
export function projectRemainingDayLedger(
  currentCharge: number,
  items: LedgerItem[],
): DayLedgerProjection {
  const openItems = items.filter((item) => item.isRoutine || !item.completedAt);
  return projectDayLedger(
    currentCharge,
    openItems.map((item) => ({ ...item, completedAt: null })),
  );
}

export type LedgerAnchor = {
  /** Observed charge at the moment of the tap (0..100). */
  charge: number;
  /** ISO timestamp of the tap. */
  at: string;
};

/**
 * Anchored day projection — ONE truth for the big segments, the row chips and
 * the forecast.
 *
 * A manual tap is not a new *morning* value, it is an observation: "right now
 * the account holds X". Everything completed BEFORE the tap is already
 * contained in that observation and must not be booked again (that double
 * booking is why the big bar and the forecast disagreed). Everything completed
 * AFTER it books normally, and the forecast continues from there.
 *
 * Vetoed rows book nothing at all — the account follows what the child did.
 */
export function projectAnchoredDayLedger(input: {
  startCharge: number;
  anchor?: LedgerAnchor | null;
  items: LedgerItem[];
}): DayLedgerProjection & { anchorCharge: number | null } {
  const { startCharge, items } = input;
  const anchor =
    input.anchor && Number.isFinite(input.anchor.charge) ? input.anchor : null;
  if (!anchor) {
    return { ...projectDayLedger(startCharge, items), anchorCharge: null };
  }

  const anchorTime = Date.parse(anchor.at);
  const isBeforeAnchor = (item: LedgerItem) =>
    !!item.completedAt &&
    Number.isFinite(anchorTime) &&
    Date.parse(item.completedAt) <= anchorTime;

  // Historical trace up to the anchor (display only — the anchor overrides it).
  const history = projectDayLedger(
    startCharge,
    items.map((item) => (isBeforeAnchor(item) ? item : { ...item, completedAt: null })),
  );

  // From the anchor on, only post-anchor reality and the open plan count.
  const forward = projectDayLedger(
    clamp(anchor.charge),
    items.map((item) => (isBeforeAnchor(item) ? { ...item, energyDelta: 0, cognitiveLoad: null, energyImpact: "neutral" as const, completedAt: item.completedAt } : item)),
  );

  const historyById = new Map(history.points.map((point) => [point.id, point]));
  const forwardById = new Map(forward.points.map((point) => [point.id, point]));

  const points = items.map<LedgerPoint>((item) => {
    const before = isBeforeAnchor(item);
    const point = (before ? historyById.get(item.id) : forwardById.get(item.id)) ??
      forwardById.get(item.id) ??
      historyById.get(item.id)!;
    return point;
  });

  return {
    startCharge: clamp(startCharge),
    anchorCharge: clamp(anchor.charge),
    currentCharge: forward.currentCharge,
    endCharge: forward.endCharge,
    points,
    tippingPointId: forward.tippingPointId,
    netDelta: forward.netDelta,
  };
}
