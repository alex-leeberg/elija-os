/**
 * Energy ACCOUNT — the one truth behind the three pills (Start / − / +).
 *
 * The segment bar shows `current`. The pills show `start`, `minus`, `plus`
 * and (folded into the matching pill) `correction`. The identity
 *
 *     current = start + plus - minus + correction
 *
 * holds BY CONSTRUCTION: `current` comes from the anchored ledger projection,
 * `plus`/`minus` are the booked activity deltas, and `correction` is defined as
 * whatever is left over. That leftover is exactly the manual tap ("this much
 * energy right now") plus any clamping at 0/100 — i.e. the honest
 * "manuelle Korrektur" line parents see in the drawer.
 *
 * The correction is DERIVED, not stored: there is no `energy_manual_baseline`
 * column. It is recomputed from anchor − calculation on every read, so it
 * shrinks again as more rows get ticked off. That is deliberate — the drawer
 * says so in plain words instead of pretending it is a booked entry.
 *
 * Rules inherited from the ledger:
 *  - only COMPLETED rows book (open rows are forecast only),
 *  - vetoed rows book zero (the load never happened),
 *  - routine containers never book on top of their children.
 *
 * Pure + React-free; tested in account.test.ts.
 */

import { activityEnergyDelta, bookedEnergyDelta, bookedTransitionCost, projectAnchoredDayLedger, type LedgerAnchor, type LedgerItem } from "./ledger";

export type AccountItem = LedgerItem & {
  /** Display only — lets the drawer render the real activity picture. */
  conceptId?: string | null;
  symbol?: string | null;
  /** Display only — two-axis emoji pair, e.g. "🤩→🪫🪫". */
  axisEmoji?: string | null;
  /**
   * `talk` marks a Talker sentence the child booked itself. It behaves exactly
   * like a completed activity in the math and only reads differently in the UI.
   */
  entryKind?: AccountEntryKind;
};

export type AccountEntryKind = "activity" | "correction" | "talk" | "transition";


export type AccountEntry = {
  id: string;
  kind: AccountEntryKind;
  label: string | null;
  startTime: string | null;
  completedAt: string | null;
  /** Signed booked value in percentage points. */
  delta: number;
  vetoed: boolean;
  conceptId: string | null;
  symbol: string | null;
  isRoutine: boolean;
  axisEmoji?: string | null;
};

export type EnergyAccount = {
  /** Morning charge (0..100). */
  start: number;
  /** Sum of booked charge-ups (>= 0). */
  plus: number;
  /** Sum of booked drains as a POSITIVE number (>= 0). */
  minus: number;
  /** Signed manual correction (tap on a segment) — 0 when untouched. */
  correction: number;
  /**
   * What the PILLS show: the booked sums with the manual correction folded into
   * whichever side it belongs to, so `start + plusTotal - minusTotal = current`
   * holds on screen. A negative correction lands on minus, a positive one on
   * plus.
   */
  plusTotal: number;
  minusTotal: number;

  /** Charge right now (0..100) — what the six segments show. */
  current: number;
  /** Projected charge at the end of the day. */
  forecastEnd: number;
  /** Completed rows that booked nothing (neutral or vetoed). */
  neutralCount: number;
  plusEntries: AccountEntry[];
  minusEntries: AccountEntry[];
  neutralEntries: AccountEntry[];
  /** Synthetic entry for the manual tap, or null. */
  correctionEntry: AccountEntry | null;
  /**
   * Difference between the pure arithmetic and what the 0..100 battery could
   * hold. Non-zero only when the day ran into the floor or the ceiling.
   */
  clampResidual: number;
  /** True once at least one row is completed — the pills appear. */
  hasBookings: boolean;
  /**
   * Yesterday's afterglow deducted from this morning's start (display only —
   * `start` already contains it). Attached by the caller that knows the day.
   */
  carry?: EnergyCarry | null;
  /** Logbook/health parts of the morning value (display only). */
  startParts?: Array<{ kind: "sleep" | "mood" | "burnout" | "health"; value: number; delta: number }>;
};

export type EnergyCarry = {
  /** Points deducted this morning (> 0). */
  penalty: number;
  /** ISO date of the day the afterglow came from. */
  fromDate: string | null;
  /** Up to three activities that left the most afterglow. */
  causes: Array<{ label: string; delta: number; afterglow: number }>;
};

const round = (n: number) => Math.round(n * 10) / 10;
const clampCharge = (n: number) => Math.max(0, Math.min(100, n));

function toEntry(item: AccountItem, delta: number): AccountEntry {
  return {
    id: item.id,
    kind: item.entryKind === "talk" ? "talk" : "activity",
    label: item.label ?? null,
    startTime: item.startTime ?? null,
    completedAt: item.completedAt ?? null,
    delta,
    vetoed: !!item.vetoedAt,
    conceptId: item.conceptId ?? null,
    symbol: item.symbol ?? null,
    isRoutine: item.isRoutine === true,
    axisEmoji: item.axisEmoji ?? null,
  };
}

export function buildEnergyAccount(input: {
  startCharge: number;
  anchor?: LedgerAnchor | null;
  items: AccountItem[];
}): EnergyAccount {
  const projection = projectAnchoredDayLedger({
    startCharge: input.startCharge,
    anchor: input.anchor ?? null,
    items: input.items,
  });

  // Routine containers are aliases for their children — never book twice.
  const executable = input.items.filter((item) => item.isRoutine !== true);
  const booked = executable.filter((item) => !!item.completedAt);

  const anchor = input.anchor && Number.isFinite(input.anchor.charge) ? input.anchor : null;
  const anchorTime = anchor ? Date.parse(anchor.at) : Number.NaN;
  const isBeforeAnchor = (item: AccountItem) =>
    !!item.completedAt &&
    Number.isFinite(anchorTime) &&
    Date.parse(item.completedAt) <= anchorTime;

  const plusEntries: AccountEntry[] = [];
  const minusEntries: AccountEntry[] = [];
  const neutralEntries: AccountEntry[] = [];
  let plus = 0;
  let minus = 0;
  /** Booked balance at the moment of the tap — the reference for the correction. */
  let bookedBeforeAnchor = 0;

  for (const item of booked) {
    if (isBeforeAnchor(item)) bookedBeforeAnchor += bookedEnergyDelta(item);
    const delta = activityEnergyDelta(item);
    const entry = toEntry(item, delta);
    // A hard start is booked before the activity it belongs to. That keeps the
    // receipt in the order a parent experienced it: transition first, activity
    // second, without changing the arithmetic.
    const transition = bookedTransitionCost(item);
    if (transition < 0) {
      minus += -transition;
      minusEntries.push({ ...toEntry(item, transition), id: `${item.id}:transition`, kind: "transition" });
    }
    if (delta > 0) {
      plus += delta;
      plusEntries.push(entry);
    } else if (delta < 0) {
      minus += -delta;
      minusEntries.push(entry);
    } else {
      neutralEntries.push(entry);
    }
  }

  const start = projection.startCharge;
  const current = projection.currentCharge;

  /**
   * The correction is EXACTLY what the parent's finger changed: the tapped
   * value minus what the account said at that moment. It is therefore signed
   * like the tap ("I pulled it down" → negative) and it does NOT wander later:
   * rows completed after the tap book on their own side and never move the
   * correction. Deriving it from the clamped `current` instead was the bug that
   * flipped a manual drain into a green "+" once the battery bottomed out at 0.
   */
  const correction = anchor ? round(clampCharge(anchor.charge) - (start + bookedBeforeAnchor)) : 0;

  const correctionEntry: AccountEntry | null =
    anchor && Math.abs(correction) >= 0.5
      ? {
          id: "manual-correction",
          kind: "correction",
          label: null,
          startTime: null,
          completedAt: anchor.at,
          delta: correction,
          vetoed: false,
          conceptId: null,
          symbol: null,
          isRoutine: false,
        }
      : null;

  // The correction rides in the list of the side it belongs to — the drawer
  // renders it as a "manuell angepasst" row, the thumbs ignore it (no picture).
  if (correctionEntry) {
    if (correctionEntry.delta < 0) minusEntries.unshift(correctionEntry);
    else plusEntries.unshift(correctionEntry);
  }

  const signed = correctionEntry ? correction : 0;
  /**
   * What the battery could not hold: the segments stop at 0 and 100, the ledger
   * does not. Keeping this out of the correction is what makes the pills honest.
   */
  const clampResidual = round(current - (start + plus - minus + signed));


  return {
    start,
    plus: round(plus),
    minus: round(minus),
    correction: signed,
    plusTotal: round(plus + Math.max(0, signed)),
    minusTotal: round(minus + Math.max(0, -signed)),
    current,
    forecastEnd: projection.endCharge,
    neutralCount: neutralEntries.length,
    plusEntries,
    minusEntries,
    neutralEntries,
    correctionEntry,
    clampResidual,
    hasBookings: booked.length > 0,
  };

}

/**
 * Keep the immutable closing statement of a past day while retaining the
 * itemised receipts that can still be reconstructed from its plan and Talker
 * records. The residual makes any later vocabulary drift explicit instead of
 * silently changing the frozen closing value.
 */
export function reconcileFrozenEnergyAccount(
  live: EnergyAccount | null,
  snapshot: { startCharge: number; endCharge: number },
): EnergyAccount {
  const delta = round(snapshot.endCharge - snapshot.startCharge);
  if (!live) {
    return {
      start: snapshot.startCharge,
      plus: Math.max(0, delta),
      minus: Math.max(0, -delta),
      correction: 0,
      plusTotal: Math.max(0, delta),
      minusTotal: Math.max(0, -delta),
      current: snapshot.endCharge,
      forecastEnd: snapshot.endCharge,
      neutralCount: 0,
      plusEntries: [],
      minusEntries: [],
      neutralEntries: [],
      correctionEntry: null,
      clampResidual: 0,
      hasBookings: delta !== 0,
    };
  }

  if (live.start === snapshot.startCharge && live.current === snapshot.endCharge) return live;

  return {
    ...live,
    start: snapshot.startCharge,
    current: snapshot.endCharge,
    forecastEnd: snapshot.endCharge,
    clampResidual: round(
      snapshot.endCharge -
        (snapshot.startCharge + live.plus - live.minus + live.correction),
    ),
  };
}
