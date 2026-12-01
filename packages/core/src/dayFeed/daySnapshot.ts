export type DayEnergySnapshot = {
  startCharge: number;
  endCharge: number;
  tippingPointId: string | null;
  source: string;
};

export type StoredDaySnapshot = {
  energySnapshot: DayEnergySnapshot | null;
  dominantSymbolSetId: string | null;
};

/** A closed day is write-once: retries may fill gaps, never rewrite history. */
export function completeDaySnapshot(
  stored: StoredDaySnapshot,
  captured: StoredDaySnapshot,
): StoredDaySnapshot {
  return {
    energySnapshot: stored.energySnapshot ?? captured.energySnapshot,
    dominantSymbolSetId: stored.dominantSymbolSetId ?? captured.dominantSymbolSetId,
  };
}