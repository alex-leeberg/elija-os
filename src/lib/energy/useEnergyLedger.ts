/**
 * useEnergyLedger — thin React binding over `energyLedgerStore`.
 *
 * Every surface that shows the account (Live hero card, sticky toolbox strip,
 * kid ribbon) mounts this hook and reads the SAME shared snapshot: same fetch,
 * same reload channel, same scroll-driven prediction, same per-item chips.
 *
 * CONTRACT: the chips and the scroll prediction are core features of Live and
 * Plan. Do not reintroduce per-component ledger fetching or "ownership".
 */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useServerFn } from "@tanstack/react-start";
import { forecastForRow, labelForRow, type PredictionPhase } from "@elija-os/core/energy/scrollPrediction";

import { buildEnergyAccount, type EnergyAccount } from "@elija-os/core/energy/account";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getEnergyLedgerStateFn, setEnergyManualLevelFn } from "@/server/energyLedger.functions";
import type { EnergyLedgerState } from "@/server/energyLedger.server";

import { subscribeEnergyLedgerReload } from "./ledgerChipStore";
import {
  applyLedgerMutation,
  attachPredictionListener,
  getLedgerSnapshot,
  reloadLedger,
  setLedgerFetcher,
  subscribeLedger,
} from "./energyLedgerStore";

export type UseEnergyLedger = {
  state: EnergyLedgerState | null;
  /** Current charge, 100 until a ledger says otherwise (future days start full). */
  charge: number;
  /** Projected charge at the row currently touching the sticky toolbox. */
  forecast: number | null;
  /** Label of that row, or null when the whole day is projected. */
  previewLabel: string | null;
  /** Energy delta of that row — drives the toolbox tint. */
  previewDelta: number | null;
  /** Earlier / now / forecast for the row driving the sticky display. */
  previewPhase: PredictionPhase;
  /** Start / minus / plus bookkeeping — the three pills read this. */
  account: EnergyAccount | null;
  reload: () => Promise<void>;
  setCharge: (charge: number) => Promise<void>;
  clearCharge: () => Promise<void>;
};

export function useEnergyLedger(
  planDate: string,
  options: { trackScroll?: boolean } = {},
): UseEnergyLedger {
  const { trackScroll = true } = options;
  const loadState = useServerFn(getEnergyLedgerStateFn);
  const saveLevel = useServerFn(setEnergyManualLevelFn);

  // Register the fetcher before the first subscription triggers a load.
  useEffect(() => {
    setLedgerFetcher(planDate, async (date) => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return null;
      return (await loadState({
        data: { accessToken, planDate: date },
      })) as EnergyLedgerState;
    });
  }, [loadState, planDate]);

  const snapshot = useSyncExternalStore(
    useCallback((listener) => subscribeLedger(planDate, listener), [planDate]),
    useCallback(() => getLedgerSnapshot(planDate), [planDate]),
    useCallback(() => getLedgerSnapshot(planDate), [planDate]),
  );

  const reload = useCallback(() => reloadLedger(planDate), [planDate]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => subscribeEnergyLedgerReload(() => void reload()), [reload]);

  useEffect(() => {
    if (!trackScroll) return;
    return attachPredictionListener();
  }, [trackScroll, snapshot.state]);

  const setCharge = useCallback(
    async (next: number) => {
      // The tap is an ANCHOR, not a new day-start: "this much energy RIGHT
      // NOW". Everything before it is history already contained in the number,
      // everything after it is re-projected from it. One shared booking path
      // (`applyLedgerMutation`) does the math and tells the other surfaces —
      // the kid ribbon moves with the tap instead of on its next poll.
      applyLedgerMutation(planDate, {
        kind: "anchor",
        charge: next,
        at: new Date().toISOString(),
      });
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      await saveLevel({ data: { accessToken, planDate, level: next } }).catch(() => null);
      await reload();
    },
    [planDate, reload, saveLevel],
  );

  const clearCharge = useCallback(async () => {
    const before = getLedgerSnapshot(planDate).state;
    applyLedgerMutation(planDate, { kind: "clearAnchor" });
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("energy-anchor-no-session");
      await saveLevel({ data: { accessToken, planDate, level: null } });
      await reload();
    } catch (error) {
      if (before) {
        const anchor = before.manualSetAt && before.manualLevel != null
          ? { kind: "anchor" as const, charge: before.manualLevel, at: before.manualSetAt }
          : null;
        if (anchor) applyLedgerMutation(planDate, anchor);
      }
      throw error;
    }
  }, [planDate, reload, saveLevel]);

  const state = snapshot.state;
  const previewItemId = snapshot.previewItemId;

  const forecast = useMemo(() => {
    if (!state) return null;
    return forecastForRow(state.items, previewItemId, state.endCharge);
  }, [previewItemId, state]);

  const previewLabel = useMemo(
    () => (state ? labelForRow(state.items, previewItemId) : null),
    [previewItemId, state],
  );

  const account = useMemo(() => {
    if (!state) return null;
    const tide = state.tide;
    const carry =
      tide && tide.carryApplied && tide.carryPenalty > 0
        ? { penalty: tide.carryPenalty, fromDate: tide.carryFromDate ?? null, causes: tide.carryCauses ?? [] }
        : null;
    const built = buildEnergyAccount({
      startCharge: state.startCharge,
      anchor:
        state.manualSetAt && state.manualLevel != null
          ? { charge: state.manualLevel, at: state.manualSetAt }
          : null,
      items: state.items.map((item) => ({
        id: item.id,
        parentId: item.parentId,
        isRoutine: item.isRoutine,
        label: item.label,
        startTime: item.startTime,
        completedAt: item.completedAt,
        vetoedAt: item.vetoedAt ?? null,
        energyDelta: item.delta,
        transitionCost: item.transitionCost ?? 0,
        conceptId: item.conceptId ?? null,
        axisEmoji: item.axisEmoji ?? null,
        entryKind: item.isTalk ? ("talk" as const) : ("activity" as const),
      })),

    });
    return { ...built, carry, startParts: state.source === "manual" ? [] : (state.startComponents ?? []) };
  }, [state]);

  const previewDelta = useMemo(() => {
    if (!state || !previewItemId) return null;
    return state.items.find((item) => item.id === previewItemId)?.delta ?? null;
  }, [previewItemId, state]);

  return {
    state,
    account,
    charge: account?.current ?? state?.currentCharge ?? 100,
    forecast,
    previewLabel,
    previewDelta,
    previewPhase: snapshot.previewPhase,
    reload,
    setCharge,
    clearCharge,
  };
}
