import type { DayEnergySnapshot } from "@/types/daySnapshot";

export type ReconstructedHistoryEnergy = {
  startCharge: number;
  endCharge: number;
  tippingPointId: string | null;
  source: DayEnergySnapshot["source"];
};

/**
 * One read-only history rule shared by list hydration and persistence.
 * A frozen value always wins; reconstruction is allowed only for a closed day
 * with concrete day evidence, so an empty legacy date never becomes a made-up
 * 50/50 statement.
 */
export function resolveHistoryEnergySnapshot({
  frozen,
  reconstructed,
  isClosedDay,
  hasDayEvidence,
}: {
  frozen: DayEnergySnapshot | null;
  reconstructed: ReconstructedHistoryEnergy | null;
  isClosedDay: boolean;
  hasDayEvidence: boolean;
}): DayEnergySnapshot | null {
  if (frozen) return frozen;
  if (!isClosedDay || !hasDayEvidence || !reconstructed) return null;
  return {
    startCharge: reconstructed.startCharge,
    endCharge: reconstructed.endCharge,
    tippingPointId: reconstructed.tippingPointId,
    source: reconstructed.source,
  };
}