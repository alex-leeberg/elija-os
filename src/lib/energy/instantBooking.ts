/**
 * instantBooking — recompute the whole energy account LOCALLY, with the same
 * core math the server uses.
 *
 * Why this exists: ticking a row off used to change nothing until a server
 * round-trip came back (and that round-trip raced the write itself, so in
 * practice the account only moved on a tab switch). The bar, the ± pills and
 * the row chips must react like a game health bar: the moment the parent taps,
 * the booking is on screen. The server refetch afterwards is a silent
 * reconciliation, not the source of the animation.
 *
 * Pure and React-free on purpose — `projectAnchoredDayLedger` is the ONE
 * projection, so an optimistic booking can never disagree with the server's.
 */
import { projectAnchoredDayLedger } from "@elija-os/core/energy/ledger";

import type { EnergyLedgerItem, EnergyLedgerState } from "@/server/energyLedger.server";

export type LedgerMutation =
  /** Row ticked off — books its cost as of `at`. */
  | { kind: "complete"; itemId: string; at: string }
  /** Tick removed — the row is forecast again. */
  | { kind: "undo"; itemId: string }
  /** Child veto — protocol only, books exactly zero. */
  | { kind: "veto"; itemId: string; at: string }
  /** A veto write failed — restore the row to the forecast. */
  | { kind: "undoVeto"; itemId: string }
  /** Parent changed what one row costs. */
  | { kind: "delta"; itemId: string; delta: number }
  /** Manual tap: "this much energy RIGHT NOW" — an anchor, not a new morning. */
  | { kind: "anchor"; charge: number; at: string }
  /** Remove the current manual anchor; completed bookings remain untouched. */
  | { kind: "clearAnchor" }
  /** Correction of the morning value; the whole day re-projects. */
  | { kind: "startCharge"; charge: number };

const clamp = (n: number) => Math.max(0, Math.min(100, n));

function mutateItems(
  items: readonly EnergyLedgerItem[],
  mutation: LedgerMutation,
): EnergyLedgerItem[] {
  if (mutation.kind === "startCharge" || mutation.kind === "anchor" || mutation.kind === "clearAnchor") return items.slice();
  // Ticking off a whole routine ticks off its steps — the container itself
  // books nothing, its children carry the cost.
  const target = items.find((item) => item.id === mutation.itemId);
  const targets = new Set<string>([mutation.itemId]);
  if (target?.isRoutine && (mutation.kind === "complete" || mutation.kind === "undo")) {
    for (const item of items) {
      if (item.parentId === mutation.itemId) targets.add(item.id);
    }
  }

  return items.map((item) => {
    if (!targets.has(item.id)) return item;
    switch (mutation.kind) {
      case "complete":
        return { ...item, completedAt: mutation.at, vetoedAt: null };
      case "undo":
        return { ...item, completedAt: null };
      case "veto":
        return { ...item, vetoedAt: mutation.at, completedAt: null };
      case "undoVeto":
        return { ...item, vetoedAt: null };
      case "delta":
        return { ...item, delta: mutation.delta, hasOverride: true };
    }
  });
}

/**
 * Applies one mutation to a ledger snapshot and re-projects everything that
 * depends on it: current charge, end charge, per-row charges, tipping point.
 */
export function bookLedgerMutation(
  state: EnergyLedgerState,
  mutation: LedgerMutation,
): EnergyLedgerState {
  const items = mutateItems(state.items, mutation);
  const startCharge =
    mutation.kind === "startCharge" ? clamp(Math.round(mutation.charge)) : state.startCharge;
  // A morning correction replaces the day's baseline, so the "right now" anchor
  // of an earlier tap is no longer the truth — exactly what the server does
  // when it writes `energy_manual_set_at = null`.
  const anchor =
    mutation.kind === "startCharge"
      ? null
      : mutation.kind === "clearAnchor"
        ? null
        : mutation.kind === "anchor"
        ? { charge: clamp(Math.round(mutation.charge)), at: mutation.at }
        : state.manualSetAt && state.manualLevel != null
          ? { charge: state.manualLevel, at: state.manualSetAt }
          : null;

  const projection = projectAnchoredDayLedger({
    startCharge,
    anchor,
    items: items.map((item) => ({
      id: item.id,
      parentId: item.parentId ?? null,
      isRoutine: item.isRoutine,
      label: item.label,
      startTime: item.startTime,
      completedAt: item.completedAt,
      vetoedAt: item.vetoedAt ?? null,
      energyDelta: item.delta,
      transitionCost: item.transitionCost ?? 0,
    })),
  });
  const points = new Map(projection.points.map((point) => [point.id, point]));

  const nextItems = items.map((item) => {
    const point = points.get(item.id);
    return point
      ? { ...item, charge: point.charge, isTippingPoint: point.isTippingPoint }
      : item;
  });
  const tipping = nextItems.find((item) => item.isTippingPoint) ?? null;

  return {
    ...state,
    startCharge,
    manualLevel:
      mutation.kind === "startCharge"
        ? startCharge
        : mutation.kind === "clearAnchor"
          ? null
        : mutation.kind === "anchor"
          ? anchor?.charge ?? state.manualLevel
          : state.manualLevel,
    manualSetAt:
      mutation.kind === "startCharge"
        ? null
        : mutation.kind === "clearAnchor"
          ? null
        : mutation.kind === "anchor"
          ? mutation.at
          : state.manualSetAt,
    currentCharge: projection.currentCharge,
    endCharge: projection.endCharge,
    tippingPointId: tipping?.id ?? null,
    tippingPointLabel: tipping?.label ?? null,
    items: nextItems,
  };
}
