export type DayEnergySnapshot = {
  startCharge: number;
  endCharge: number;
  tippingPointId: string | null;
  source: "manual" | "logbook" | "logbook_health" | "default";
};