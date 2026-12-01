/**
 * Tide sequence — why ORDER decides whether a day tips.
 *
 * One pure module shared by the template auto-update, the parents' Live
 * battery, the public Tide article and its A4 PDF, so "bridge", "stack" and
 * "tipping point" can never mean different things on different screens.
 *
 * - A *bridge* is a calm step (neutral or charging) directly after a
 *   draining one: it separates two loads.
 * - A *stack* is two draining steps back to back with nothing in between.
 * - The *trough* is the lowest charge of a sequence; the tipping point is the
 *   first step that pushes the charge below the shared critical floor (the
 *   same rule as the live ledger).
 *
 * Everything here is model arithmetic, never a measurement or a promise.
 */
import { isBedtimeActivity } from "../kid/nightMode";
import { ENERGY_MODEL_V2, energyBookingV2, energyStepV2FromDelta, type AfterglowTendency, type EnergyStepV2 } from "./energyModelV2";

export const TIDE_SEQUENCE_FLOOR = ENERGY_MODEL_V2.criticalFloor;

export type SequenceKind = "drain" | "calm" | "unknown";

export function sequenceKind(step: string | null | undefined): SequenceKind {
  if (step === "drain1" || step === "drain2") return "drain";
  if (step === "neutral" || step === "charge1" || step === "charge2") return "calm";
  return "unknown";
}

/**
 * The step the sequence logic reads, with the ledger's own precedence: a valid
 * model-v2 label first, otherwise the sign of what the ledger actually books
 * (a legacy value or a label still waiting for review). Zero or no booking is
 * no evidence, so it stays unknown and never creates a bridge or a pinch point.
 */
export function effectiveSequenceStep(input: { step?: string | null; bookedDelta?: number | null }): EnergyStepV2 | null {
  if (sequenceKind(input.step) !== "unknown") return input.step as EnergyStepV2;
  const delta = input.bookedDelta;
  if (typeof delta !== "number" || !Number.isFinite(delta) || delta === 0) return null;
  return energyStepV2FromDelta(delta);
}

export type SequenceEntry = { id: string; step: string | null | undefined; vetoed?: boolean };
export type SequenceBridge = { afterId: string; bridgeId: string };
export type SequenceStack = { firstId: string; secondId: string };

/**
 * Bridges and stacks in waterfall order. Vetoed rows never happened, so they
 * are skipped; a step without a known energy breaks adjacency (no evidence,
 * no warning).
 */
export function findSequencePatterns(entries: readonly SequenceEntry[]): { bridges: SequenceBridge[]; stacks: SequenceStack[] } {
  const bridges: SequenceBridge[] = [];
  const stacks: SequenceStack[] = [];
  let previous: { id: string; kind: SequenceKind } | null = null;
  for (const entry of entries) {
    if (entry.vetoed) continue;
    const kind = sequenceKind(entry.step);
    if (previous?.kind === "drain" && kind === "calm") bridges.push({ afterId: previous.id, bridgeId: entry.id });
    if (previous?.kind === "drain" && kind === "drain") stacks.push({ firstId: previous.id, secondId: entry.id });
    previous = { id: entry.id, kind };
  }
  return { bridges, stacks };
}

export type ChargeStep = { id: string; delta: number };
export type ChargeCurve = {
  startCharge: number;
  points: Array<{ id: string; charge: number }>;
  endCharge: number;
  /** Lowest point after a step (null for an empty sequence). */
  trough: { id: string; charge: number } | null;
  /** First step that crosses the floor from above — the ledger's tipping point. */
  tippingId: string | null;
  /** True when any point of the sequence sits below the floor. */
  belowFloor: boolean;
};

/** Same clamp as the live ledger (`ledger.ts`), so both curves agree to the point. */
const clamp = (value: number) => Math.max(0, Math.min(100, value));

/** Cumulative charge over booked deltas, clamped to the 0..100 battery. */
export function chargeCurve(startCharge: number, steps: readonly ChargeStep[], floor: number = TIDE_SEQUENCE_FLOOR): ChargeCurve {
  let charge = clamp(startCharge);
  let trough: { id: string; charge: number } | null = null as { id: string; charge: number } | null;
  let tippingId: string | null = null as string | null;
  const points: Array<{ id: string; charge: number }> = [];
  for (const step of steps) {
    const previous = charge;
    charge = clamp(charge + step.delta);
    if (!tippingId && previous >= floor && charge < floor) tippingId = step.id;
    if (!trough || charge < trough.charge) trough = { id: step.id, charge };
    points.push({ id: step.id, charge });
  }
  return {
    startCharge: clamp(startCharge),
    points,
    endCharge: charge,
    trough,
    tippingId,
    belowFloor: points.some((point) => point.charge < floor),
  };
}

/** The bridge the what-if inserts: 30 calm, gently charging minutes. */
export const SEQUENCE_BRIDGE = { step: "charge1" as EnergyStepV2, afterglowTendency: "none" as AfterglowTendency, durationMinutes: 30 };
export const SEQUENCE_BRIDGE_DELTA = energyBookingV2(SEQUENCE_BRIDGE);
export const SEQUENCE_BRIDGE_ID = "__bridge";

export type BridgeWhatIf = {
  before: ChargeCurve;
  after: ChargeCurve;
  /** How many points the lowest charge rises. */
  troughGain: number;
  /** The day tipped without the bridge and no longer does with it. */
  avoidsTipping: boolean;
};

/**
 * What the model says about one bridge right after `afterId`. Uses the same
 * booked deltas as the caller's own forecast, so "before" equals what the
 * parent already sees on the battery.
 */
export function bridgeWhatIf(
  startCharge: number,
  steps: readonly ChargeStep[],
  /** Insert after this step; `null` = before the first step (the load just ended). */
  afterId: string | null,
  bridgeDelta: number = SEQUENCE_BRIDGE_DELTA,
  floor: number = TIDE_SEQUENCE_FLOOR,
): BridgeWhatIf | null {
  const index = afterId === null ? -1 : steps.findIndex((step) => step.id === afterId);
  if (afterId !== null && index < 0) return null;
  const before = chargeCurve(startCharge, steps, floor);
  const withBridge = [...steps.slice(0, index + 1), { id: SEQUENCE_BRIDGE_ID, delta: bridgeDelta }, ...steps.slice(index + 1)];
  const after = chargeCurve(startCharge, withBridge, floor);
  const troughBefore = before.trough?.charge ?? before.startCharge;
  const troughAfter = after.trough?.charge ?? after.startCharge;
  return {
    before,
    after,
    troughGain: troughAfter - troughBefore,
    avoidsTipping: before.belowFloor && !after.belowFloor,
  };
}

/** Booked delta of a model-v2 step for sequence math (vetoed rows book zero). */
export function sequenceBooking(input: { step: EnergyStepV2; durationMinutes?: number | null; occurrences30d?: number | null; vetoed?: boolean }): number {
  if (input.vetoed) return 0;
  return energyBookingV2(input);
}

/* ---------- Live: the rest of today ---------- */

export type LiveSequenceItem = {
  id: string;
  label: string | null;
  /** Activity flag (activity_concepts.is_bedtime); falls back to the known bedtime labels. */
  isBedtime?: boolean | null;
  isRoutine?: boolean;
  isTalk?: boolean;
  completedAt?: string | null;
  vetoedAt?: string | null;
  energyStepV2?: string | null;
  /** The activity's booked delta (without transition cost), as the ledger returns it. */
  delta: number;
  transitionCost?: number | null;
};

export type LiveSequenceInsight = {
  /** Open executable steps left today. */
  openCount: number;
  /** Open steps with a known model-v2 energy (sequence evidence). */
  rated: number;
  /** Buffers ahead (including one right after the step just finished). */
  bridges: number;
  nextStack: { first: { id: string; label: string | null }; second: { id: string; label: string | null } } | null;
  /**
   * What one calm 30-minute buffer between the two steps changes (model
   * numbers): the charge right after the pinch point, and whether the whole
   * rest of the day would then stay above the floor.
   */
  whatIf: { before: number; after: number; avoidsTipping: boolean } | null;
};

/**
 * Sequence view of the rest of today on the SAME order and booked numbers as
 * the live ledger forecast (routine containers and talk rows excluded, like
 * `projectDayLedger`), so the hint can never disagree with the battery.
 */
export function analyzeLiveSequence(input: { currentCharge: number; items: readonly LiveSequenceItem[] }): LiveSequenceInsight {
  const executable = input.items.filter((item) => !item.isRoutine && !item.isTalk);
  const open = executable.filter((item) => !item.completedAt && !item.vetoedAt);
  const lastDone = [...executable].reverse().find((item) => item.completedAt && !item.vetoedAt) ?? null;
  const steps: ChargeStep[] = open.map((item) => ({ id: item.id, delta: item.delta + Math.min(0, item.transitionCost ?? 0) }));
  const openIds = new Set(open.map((item) => item.id));
  const byId = new Map(executable.map((item) => [item.id, item]));
  const context = lastDone ? [lastDone, ...open] : open;
  const stepOf = (item: LiveSequenceItem) => effectiveSequenceStep({ step: item.energyStepV2, bookedDelta: item.delta });
  const patterns = findSequencePatterns(context.map((item) => ({ id: item.id, step: stepOf(item) })));
  // Bedtime after a load is no pinch point: the night is the recovery, a buffer before it is no advice.
  const stack =
    patterns.stacks.find((candidate) => {
      const second = byId.get(candidate.secondId);
      return openIds.has(candidate.secondId) && !isBedtimeActivity({ isBedtime: second?.isBedtime, label: second?.label });
    }) ?? null;
  let whatIf: LiveSequenceInsight["whatIf"] = null;
  if (stack) {
    const result = bridgeWhatIf(input.currentCharge, steps, openIds.has(stack.firstId) ? stack.firstId : null);
    const before = result?.before.points.find((point) => point.id === stack.secondId)?.charge;
    const after = result?.after.points.find((point) => point.id === stack.secondId)?.charge;
    if (result && before != null && after != null && after > before) {
      whatIf = { before, after, avoidsTipping: result.avoidsTipping };
    }
  }
  const ref = (id: string) => ({ id, label: byId.get(id)?.label ?? null });
  return {
    openCount: open.length,
    rated: open.filter((item) => stepOf(item) !== null).length,
    bridges: patterns.bridges.filter((bridge) => openIds.has(bridge.bridgeId)).length,
    nextStack: stack ? { first: ref(stack.firstId), second: ref(stack.secondId) } : null,
    whatIf,
  };
}
