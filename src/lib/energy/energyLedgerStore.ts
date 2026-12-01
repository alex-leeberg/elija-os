/**
 * energyLedgerStore — ONE ledger per plan date, shared by every surface.
 *
 * CONTRACT (do not weaken without an explicit product request):
 *  - The Live hero card, the sticky toolbox strip and the ± chips on the plan
 *    rows all read the SAME snapshot. There is no "owner": whoever mounts
 *    first triggers the fetch, everybody else joins. Chips only disappear when
 *    the last subscriber for a date unmounts.
 *  - The scroll-driven prediction lives here too, so number, segments and tint
 *    always move together.
 *
 * The previous claim-once ownership model made the second loader a permanent
 * passive reader and cleared the chips on the owner's unmount — that is how the
 * card colours, the chips and the scroll prediction vanished.
 */
import type { EnergyLedgerState } from "@/server/energyLedger.server";
import { pickPredictionRowId, predictionPhaseForRows, resolveDockedPrediction, type PredictionPhase } from "@elija-os/core/energy/scrollPrediction";
import { isNowDocked } from "@/lib/planner/liveNavi";

import {
  broadcastLedgerMutation,
  publishEnergyChips,
  clearEnergyChips,
  subscribeLedgerMutationBroadcast,
} from "./ledgerChipStore";
import { bookLedgerMutation, type LedgerMutation } from "./instantBooking";

export type LedgerFetcher = (planDate: string) => Promise<EnergyLedgerState | null>;

export type LedgerEntrySnapshot = {
  state: EnergyLedgerState | null;
  previewItemId: string | null;
  previewPhase: PredictionPhase;
};

type Entry = LedgerEntrySnapshot & {
  listeners: Set<() => void>;
  fetcher: LedgerFetcher | null;
  loading: boolean;
  /** A reload asked for while one was in flight — run it, never drop it. */
  pendingReload: boolean;
};

const entries = new Map<string, Entry>();
/** The date whose items currently populate the chip store. */
let chipDate: string | null = null;

const EMPTY: LedgerEntrySnapshot = { state: null, previewItemId: null, previewPhase: "now" };

function entryFor(planDate: string): Entry {
  let entry = entries.get(planDate);
  if (!entry) {
    entry = {
      state: null,
      previewItemId: null,
      previewPhase: "now",
      listeners: new Set(),
      fetcher: null,
      loading: false,
      pendingReload: false,
    };
    entries.set(planDate, entry);
  }
  return entry;
}

function emit(planDate: string) {
  const entry = entries.get(planDate);
  if (!entry) return;
  for (const listener of entry.listeners) listener();
}

function republishChips(planDate: string) {
  const entry = entries.get(planDate);
  if (!entry?.state) return;
  chipDate = planDate;
  publishEnergyChips(entry.state.items);
}

export function getLedgerSnapshot(planDate: string): LedgerEntrySnapshot {
  const entry = entries.get(planDate);
  if (!entry) return EMPTY;
  return entry;
}

export function setLedgerFetcher(planDate: string, fetcher: LedgerFetcher): void {
  entryFor(planDate).fetcher = fetcher;
}

export function setLedgerState(planDate: string, state: EnergyLedgerState | null): void {
  const entry = entryFor(planDate);
  // useSyncExternalStore compares snapshots with Object.is. Keep the mutable
  // listener/fetcher internals, but publish a fresh snapshot object whenever
  // render-visible state changes so React actually re-renders.
  entries.set(planDate, { ...entry, state });
  republishChips(planDate);
  emit(planDate);
}

/**
 * Refetch the day. A request arriving while one is in flight is QUEUED, never
 * dropped: the old "already loading → return" guard swallowed exactly the
 * reload that ran after a write had landed, which is why a tick-off only showed
 * up on the next tab switch.
 */
export async function reloadLedger(planDate: string): Promise<void> {
  const entry = entryFor(planDate);
  if (!entry.fetcher) return;
  if (entry.loading) {
    entry.pendingReload = true;
    return;
  }
  entry.loading = true;
  try {
    const next = await entry.fetcher(planDate);
    if (next) setLedgerState(planDate, next);
  } catch {
    /* offline / no session — surfaces keep their defaults */
  } finally {
    // `setLedgerState` replaces the entry object, so always re-resolve it.
    const current = entries.get(planDate);
    if (current) {
      current.loading = false;
      if (current.pendingReload) {
        current.pendingReload = false;
        void reloadLedger(planDate);
      }
    }
  }
}

/**
 * Book a change locally, right now, with the same math the server uses, and
 * tell the other surfaces (kid view, second tab) to do the same. The server
 * refetch that follows the write is only a reconciliation.
 */
export function applyLedgerMutation(
  planDate: string,
  mutation: LedgerMutation,
  options: { broadcast?: boolean } = {},
): void {
  const entry = entries.get(planDate);
  if (entry?.state) setLedgerState(planDate, bookLedgerMutation(entry.state, mutation));
  if (options.broadcast !== false) broadcastLedgerMutation(planDate, mutation);
}

/**
 * Same as `applyLedgerMutation`, but for callers that only know the row (drawer
 * fields, row buttons): books into whichever loaded day contains that row.
 */
export function applyItemLedgerMutation(
  mutation: Extract<LedgerMutation, { itemId: string }>,
): void {
  for (const [planDate, entry] of entries) {
    if (!entry.state?.items.some((item) => item.id === mutation.itemId)) continue;
    applyLedgerMutation(planDate, mutation);
  }
}

let mutationBridge: (() => void) | null = null;

/** Applies mutations that another tab/view booked. Idempotent. */
function ensureMutationBridge(): void {
  if (mutationBridge) return;
  mutationBridge = subscribeLedgerMutationBroadcast((planDate, mutation) => {
    applyLedgerMutation(planDate, mutation as LedgerMutation, { broadcast: false });
  });
}

export function setLedgerPreview(planDate: string, itemId: string | null, phase: PredictionPhase = "now"): void {
  const entry = entryFor(planDate);
  if (entry.previewItemId === itemId && entry.previewPhase === phase) return;
  entries.set(planDate, { ...entry, previewItemId: itemId, previewPhase: phase });
  emit(planDate);
}

export function subscribeLedger(planDate: string, listener: () => void): () => void {
  ensureMutationBridge();
  const entry = entryFor(planDate);
  entry.listeners.add(listener);
  // A late joiner must see the chips even if a sibling published them earlier.
  if (entry.state) republishChips(planDate);
  return () => {
    entry.listeners.delete(listener);
    if (entry.listeners.size > 0) return;
    entries.delete(planDate);
    if (chipDate === planDate) {
      chipDate = null;
      clearEnergyChips();
    }
  };
}

export function ledgerSubscriberCount(planDate: string): number {
  return entries.get(planDate)?.listeners.size ?? 0;
}

/** Test seam — resets module state between tests. */
export function __resetLedgerStore(): void {
  entries.clear();
  chipDate = null;
  clearEnergyChips();
}

/* ------------------------------------------------------------------ *
 * Scroll prediction — one global listener, measured against the real
 * sticky toolbox, applied to every subscribed date.
 * ------------------------------------------------------------------ */

export function measurePrediction(): void {
  if (typeof document === "undefined") return;
  const explicitBoundary = document.querySelector<HTMLElement>("[data-energy-prediction-boundary]");
  const toolbox = document.querySelector<HTMLElement>("[data-planner-toolbox]");
  const boundaryElement = explicitBoundary ?? toolbox;
  const boundary = boundaryElement ? boundaryElement.getBoundingClientRect().bottom : 200;
  if (toolbox) {
    // Docked activity cards rest exactly under the sticky toolbox.
    const stickyTop = parseFloat(getComputedStyle(toolbox).top) || 0;
    const dockTop = `${Math.round(stickyTop + toolbox.offsetHeight)}px`;
    if (document.documentElement.style.getPropertyValue("--live-dock-top") !== dockTop)
      document.documentElement.style.setProperty("--live-dock-top", dockTop);
  }
  const phaseOf = new Map<string, PredictionPhase | undefined>();
  // Booking sentences above a card stand in for that card (same id + phase).
  const rows = Array.from(
    document.querySelectorAll<HTMLElement>("[data-planner-row-id], [data-energy-prediction-row]"),
  ).map((row) => {
    const id = row.dataset["plannerRowId"] ?? row.dataset["energyPredictionRow"] ?? "";
    const phase = row.dataset["energyPredictionPhase"] as PredictionPhase | undefined;
    if (row.dataset["plannerRowId"]) phaseOf.set(id, phase);
    // A sticky docked card sits exactly ON the line; 1px tolerance keeps it driving.
    return { id, top: row.getBoundingClientRect().top - 1, phase };
  }).map((row) => ({ ...row, phase: row.phase ?? phaseOf.get(row.id) }));
  const episode = document.querySelector<HTMLElement>("[data-now-episode='true']");
  const dockedNowRowId =
    episode && toolbox && isNowDocked(episode.getBoundingClientRect().top, toolbox.getBoundingClientRect().bottom)
      ? (episode.querySelector<HTMLElement>("[data-planner-row-id]")?.dataset["plannerRowId"] ?? null)
      : null;
  const { rowId, phase } = resolveDockedPrediction(
    { rowId: pickPredictionRowId(rows, boundary), phase: predictionPhaseForRows(rows, boundary) },
    dockedNowRowId,
  );
  for (const planDate of entries.keys()) setLedgerPreview(planDate, rowId, phase);
}

let scrollRefs = 0;
let detach: (() => void) | null = null;

export function attachPredictionListener(): () => void {
  scrollRefs += 1;
  if (scrollRefs === 1 && typeof window !== "undefined") {
    const onScroll = () => measurePrediction();
    onScroll();
    // `capture` so inner scroll containers (fullscreen planner overlay) fire too.
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll, { passive: true });
    detach = () => {
      window.removeEventListener("scroll", onScroll, { capture: true } as EventListenerOptions);
      window.removeEventListener("resize", onScroll);
    };
  } else {
    measurePrediction();
  }
  return () => {
    scrollRefs -= 1;
    if (scrollRefs <= 0) {
      scrollRefs = 0;
      detach?.();
      detach = null;
    }
  };
}
