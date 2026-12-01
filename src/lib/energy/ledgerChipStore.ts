/**
 * ledgerChipStore — tiny external store that carries the Energy Ledger's
 * per-item deltas from the card that fetches them (`LiveEnergyCard`) to the
 * plan rows that render the ± chips (`SharedQueueEditor`).
 *
 * A module store (instead of a context provider) keeps the rows decoupled:
 * the queue editor is rendered in several trees (Live tab, Plan day, timeline)
 * and must stay chip-less wherever no ledger has been published.
 */

export type EnergyChip = {
  /** Cost of this item in energy points (negative = drains). */
  delta: number;
  /** True when a parent explicitly overrode the derived value. */
  hasOverride: boolean;
  /** True for the item where the account crosses the low floor. */
  isTippingPoint: boolean;
  /** Tide Model demand level, when the concept carries one. */
  demand?: string | null;
  energyStepV2?: string | null;
  afterglowTendency?: string | null;
  startFeel?: string | null;
  afterBattery?: string | null;
  afterglowOverride?: string | null;
};

type Snapshot = ReadonlyMap<string, EnergyChip>;

const EMPTY: Snapshot = new Map();

let snapshot: Snapshot = EMPTY;
const listeners = new Set<() => void>();

/**
 * There is no publisher "ownership" any more: `energyLedgerStore` keeps exactly
 * one ledger per plan date and is the only caller of `publishEnergyChips`. The
 * former claim-once guard turned the second loader into a permanent passive
 * reader and cleared the chips on the owner's unmount.
 */
export function publishEnergyChips(
  items: ReadonlyArray<{
    id: string;
    delta: number;
    hasOverride?: boolean;
    isTippingPoint?: boolean;
    demand?: string | null;
    energyStepV2?: string | null;
    afterglowTendency?: string | null;
    startFeel?: string | null;
    afterBattery?: string | null;
    afterglowOverride?: string | null;
  }>,
): void {
  const next = new Map<string, EnergyChip>();
  for (const item of items) {
    if (!item.id || !Number.isFinite(item.delta)) continue;
    next.set(item.id, {
      delta: item.delta,
      hasOverride: !!item.hasOverride,
      isTippingPoint: !!item.isTippingPoint,
      ...(item.demand ? { demand: item.demand } : {}),
      ...(item.energyStepV2 ? { energyStepV2: item.energyStepV2 } : {}),
      ...(item.afterglowTendency ? { afterglowTendency: item.afterglowTendency } : {}),
      ...(item.startFeel ? { startFeel: item.startFeel } : {}),
      ...(item.afterBattery ? { afterBattery: item.afterBattery } : {}),
      ...(item.afterglowOverride ? { afterglowOverride: item.afterglowOverride } : {}),
    });
  }
  snapshot = next;
  for (const listener of listeners) listener();
}

function clearChips(): void {
  if (snapshot.size === 0) return;
  snapshot = EMPTY;
  for (const listener of listeners) listener();
}

export function clearEnergyChips(): void {
  clearChips();
}


export function getEnergyChipSnapshot(): Snapshot {
  return snapshot;
}

export function subscribeEnergyChips(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Resolves a chip for a planner row, preferring its planned_day_items id. */
export function resolveEnergyChip(
  chips: Snapshot,
  ids: ReadonlyArray<string | null | undefined>,
): EnergyChip | null {
  for (const id of ids) {
    if (!id) continue;
    const chip = chips.get(id);
    if (chip) return chip;
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * Reload channel — anything that changes the day (completing an item,
 * overriding a cost, replanning) asks the ledger owner to refetch.
 * ------------------------------------------------------------------ */

const reloadListeners = new Set<() => void>();
type MutationListener = (planDate: string, mutation: unknown) => void;
const mutationListeners = new Set<MutationListener>();

/**
 * Cross-surface channel: the Kid View and the parent cockpit usually live in
 * different tabs (or in the kiosk overlay), so a tick-off must reach the other
 * side immediately instead of waiting for a poll.
 *
 * Two message kinds ride on it: `reload` (refetch from the server) and
 * `mutation` (book this change locally RIGHT NOW). The mutation message is what
 * makes the other surface animate in the same second instead of after a
 * round-trip.
 */
const RELOAD_CHANNEL = "elija.energy-ledger-reload";
let reloadChannel: BroadcastChannel | null = null;

function ensureReloadChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!reloadChannel) {
    reloadChannel = new BroadcastChannel(RELOAD_CHANNEL);
    reloadChannel.onmessage = (event: MessageEvent) => {
      const data = event.data as { kind?: string; planDate?: string; mutation?: unknown } | null;
      if (data?.kind === "mutation" && data.planDate) {
        for (const listener of mutationListeners) listener(data.planDate, data.mutation);
        return;
      }
      for (const listener of reloadListeners) listener();
    };
  }
  return reloadChannel;
}

export function requestEnergyLedgerReload(): void {
  for (const listener of reloadListeners) listener();
  ensureReloadChannel()?.postMessage({ kind: "reload", at: Date.now() });
}

export function subscribeEnergyLedgerReload(listener: () => void): () => void {
  reloadListeners.add(listener);
  ensureReloadChannel();
  return () => {
    reloadListeners.delete(listener);
  };
}

/** Tell the other tabs/views to book the same change locally. */
export function broadcastLedgerMutation(planDate: string, mutation: unknown): void {
  ensureReloadChannel()?.postMessage({ kind: "mutation", planDate, mutation });
}

export function subscribeLedgerMutationBroadcast(listener: MutationListener): () => void {
  mutationListeners.add(listener);
  ensureReloadChannel();
  return () => {
    mutationListeners.delete(listener);
  };
}
