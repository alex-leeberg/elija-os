import {
  projectEnergyModelV2,
  type EnergyModelV2Item,
} from "./energyModelV2";
import { chargeCurve, findSequencePatterns } from "./tideSequence";

/** Example days shown on /energie — values always come from the real Tide Model. */
export type TideExampleVariant = "birthdayPacked" | "birthdayBuffered";

export const TIDE_EXAMPLE_START_CHARGE = 80;

export const TIDE_EXAMPLE_DAYS: Record<TideExampleVariant, EnergyModelV2Item[]> = {
  birthdayPacked: [
    { id: "guests", step: "drain2", afterglowTendency: "often", durationMinutes: 30, occurrences30d: 5 },
    { id: "presents", step: "drain1", afterglowTendency: "may", durationMinutes: 30, occurrences30d: 5 },
    { id: "cake", step: "drain2", afterglowTendency: "often", durationMinutes: 30, occurrences30d: 5 },
  ],
  birthdayBuffered: [
    { id: "guests", step: "drain2", afterglowTendency: "often", durationMinutes: 30, occurrences30d: 5 },
    { id: "quiet-break", step: "charge1", afterglowTendency: "none", durationMinutes: 30 },
    { id: "presents", step: "drain1", afterglowTendency: "may", durationMinutes: 30, occurrences30d: 5 },
    { id: "trampoline", step: "charge2", afterglowTendency: "none", durationMinutes: 30 },
    { id: "cake", step: "drain2", afterglowTendency: "often", durationMinutes: 30, occurrences30d: 5 },
  ],
};

export function projectTideExampleDay(variant: TideExampleVariant) {
  return projectEnergyModelV2({ startCharge: TIDE_EXAMPLE_START_CHARGE, items: TIDE_EXAMPLE_DAYS[variant] });
}

export type TideExampleChartPoint = {
  itemId: string;
  kind: "start" | "end";
  minutes: number;
  charge: number;
};

export type TideExampleRow = {
  itemId: string;
  charge: number;
  afterglow: number;
  afterglowChange: number;
};

/** Display rows derived from the same projection, including per-activity carry-over movement. */
export function tideExampleRows(variant: TideExampleVariant): TideExampleRow[] {
  let previousAfterglow = 0;
  return projectTideExampleDay(variant).points.map((point) => {
    const row = {
      itemId: point.id,
      charge: point.charge,
      afterglow: point.afterglow,
      afterglowChange: point.afterglow - previousAfterglow,
    };
    previousAfterglow = point.afterglow;
    return row;
  });
}

/** A step chart: charge holds between activities and changes across their real duration. */
export function tideExampleChartPoints(variant: TideExampleVariant): TideExampleChartPoint[] {
  const items = TIDE_EXAMPLE_DAYS[variant];
  const projection = projectTideExampleDay(variant);
  const points: TideExampleChartPoint[] = [];
  let charge = TIDE_EXAMPLE_START_CHARGE;

  projection.points.forEach((point, index) => {
    const item = items[index];
    if (!item) return;
    const startMinutes = variant === "birthdayPacked" ? 600 + index * 30 : 600 + index * 30;
    const durationMinutes = item.durationMinutes ?? 30;
    points.push({ itemId: point.id, kind: "start", minutes: startMinutes, charge });
    points.push({ itemId: point.id, kind: "end", minutes: startMinutes + durationMinutes, charge: point.charge });
    charge = point.charge;
  });

  return points;
}

/* ---------- Sequence chapter: same activities, different order ---------- */

export type TideSequenceVariant = "stacked" | "bridged";
export const TIDE_SEQUENCE_VARIANTS: readonly TideSequenceVariant[] = ["stacked", "bridged"];
/** Charge when the school day begins in the sequence example. */
export const TIDE_SEQUENCE_START_CHARGE = 80;

const SEQ = {
  school: { id: "school", step: "drain2", afterglowTendency: "often", durationMinutes: 60, occurrences30d: 20 },
  shopping: { id: "shopping", step: "drain1", afterglowTendency: "may", durationMinutes: 30, occurrences30d: 5 },
  homework: { id: "homework", step: "drain1", afterglowTendency: "may", durationMinutes: 30, occurrences30d: 10 },
  trampoline: { id: "trampoline", step: "charge2", afterglowTendency: "none", durationMinutes: 30, occurrences30d: 10 },
} satisfies Record<string, EnergyModelV2Item>;

/** Identical four activities; only the position of the trampoline changes. */
export const TIDE_SEQUENCE_DAYS: Record<TideSequenceVariant, EnergyModelV2Item[]> = {
  stacked: [SEQ.school, SEQ.shopping, SEQ.homework, SEQ.trampoline],
  bridged: [SEQ.school, SEQ.trampoline, SEQ.shopping, SEQ.homework],
};

export function projectTideSequenceExample(variant: TideSequenceVariant) {
  const items = TIDE_SEQUENCE_DAYS[variant];
  const projection = projectEnergyModelV2({ startCharge: TIDE_SEQUENCE_START_CHARGE, items });
  const curve = chargeCurve(TIDE_SEQUENCE_START_CHARGE, projection.points.map((point) => ({ id: point.id, delta: point.delta })));
  const patterns = findSequencePatterns(items.map((item) => ({ id: item.id, step: item.step })));
  return { items, projection, curve, patterns };
}
