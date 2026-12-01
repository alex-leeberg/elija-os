import { useSyncExternalStore } from "react";

import {
  getEnergyChipSnapshot,
  resolveEnergyChip,
  subscribeEnergyChips,
  type EnergyChip,
} from "./ledgerChipStore";

/**
 * Returns the Energy-Ledger chip for a planner row, or null when no ledger has
 * been published for the current day (then the rows render unchanged).
 */
export function useEnergyChip(...ids: Array<string | null | undefined>): EnergyChip | null {
  const chips = useSyncExternalStore(
    subscribeEnergyChips,
    getEnergyChipSnapshot,
    getEnergyChipSnapshot,
  );
  return resolveEnergyChip(chips, ids);
}
