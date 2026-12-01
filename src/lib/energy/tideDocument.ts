import {
  ENERGY_MODEL_V2,
  ENERGY_STEP_V2_DELTA,
  ENERGY_STEP_V2_GLYPH,
  ENERGY_STEP_V2_ORDER,
  type EnergyStepV2,
} from "@elija-os/core/energy/energyModelV2";
import {
  TIDE_EXAMPLE_DAYS,
  TIDE_EXAMPLE_START_CHARGE,
  TIDE_SEQUENCE_START_CHARGE,
  TIDE_SEQUENCE_VARIANTS,
  projectTideExampleDay,
  projectTideSequenceExample,
  tideExampleChartPoints,
  tideExampleRows,
  type TideExampleVariant,
} from "@elija-os/core/energy/tideExampleDays";
import {
  AFTER_BATTERY_ORDER,
  START_FEEL_ORDER,
  TRANSITION_COST,
  resolveTwoAxis,
} from "@elija-os/core/energy/twoAxisModel";
import { SEQUENCE_BRIDGE_DELTA, TIDE_SEQUENCE_FLOOR } from "@elija-os/core/energy/tideSequence";

import i18n from "@/i18n";
import { PUBLIC_SITE } from "@/lib/publicMetadata";
import type { ScienceStudyPayload } from "@/server/science.server";

export type TideLocale = "de" | "en";

export const TIDE_STUDY_ORDER = [
  "interoception-autism-williams",
  "autistic-burnout-raymaker",
  "intense-world-theory",
  "attention-monotropism-autism",
  "executive-dysfunction-in-autism",
  "polyvagal-perspective-autism",
  "circadian-rhythms-sleep-autism-martinez",
] as const;

/** Studies the order chapter may point to — context for task switching, never proof of the model's numbers. */
export const TIDE_SEQUENCE_STUDIES = ["attention-monotropism-autism", "executive-dysfunction-in-autism"] as const;

export function hasCompleteTideStudies(studies: Pick<ScienceStudyPayload, "slug">[]): boolean {
  return TIDE_STUDY_ORDER.every((slug) => studies.some((study) => study.slug === slug));
}

const textList = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (value && typeof value === "object") return Object.values(value).filter((item): item is string => typeof item === "string");
  return [];
};

const objectList = (value: unknown): Array<{ title: string; body: string }> =>
  (Array.isArray(value) ? value : [])
    .filter((item): item is { title: unknown; body: unknown } => Boolean(item) && typeof item === "object")
    .map((item) => ({ title: String(item.title ?? ""), body: String(item.body ?? "") }))
    .filter((item) => item.title && item.body);

export function buildTideDocument(locale: TideLocale, studies: ScienceStudyPayload[] = []) {
  const t = i18n.getFixedT(locale, "planner");
  const tx = (key: string, options?: Record<string, unknown>) => t(`tidePage.${key}`, options);
  const energy = (key: string, options?: Record<string, unknown>) => t(`energy.${key}`, options);
  const variants: TideExampleVariant[] = ["birthdayPacked", "birthdayBuffered"];

  return {
    locale,
    meta: {
      title: tx("title"),
      subject: tx("metaDescription"),
      author: "Elija OS",
      fileName: locale === "de" ? "elija-os-gezeiten-modell.pdf" : "elija-os-tide-model.pdf",
      sourceRoot: PUBLIC_SITE,
      sourceUrl: `${PUBLIC_SITE}/energie${locale === "en" ? "?lang=en" : ""}`,
    },
    hero: { eyebrow: tx("eyebrow"), title: tx("title"), lead: tx("lead") },
    wave: {
      eyebrow: tx("imageEyebrow"), title: tx("imageTitle"), body: tx("imageBody"),
      beats: textList(tx("imageBeats", { returnObjects: true })),
    },
    paradox: {
      eyebrow: tx("paradoxEyebrow"), title: tx("paradoxTitle"), body: tx("paradox"),
      rules: textList(tx("rules", { returnObjects: true })),
    },
    carry: {
      eyebrow: tx("carryEyebrow"), title: tx("carryTitle"), body: tx("carryBody"), quote: tx("carryQuote"),
      formulaTitle: tx("formulaTitle"), formula: textList(tx("formula", { returnObjects: true })),
    },
    levels: {
      eyebrow: tx("levelsEyebrow"), title: tx("levelsTitle"), body: tx("levelsLead"),
      items: ENERGY_STEP_V2_ORDER.map((step) => ({
        step,
        glyph: ENERGY_STEP_V2_GLYPH[step],
        delta: ENERGY_STEP_V2_DELTA[step],
        title: energy(`modelV2.steps.${step}`),
        body: energy(`modelV2.stepHelp.${step}`),
      })),
    },
    ledger: {
      eyebrow: tx("ledgerEyebrow"), title: tx("ledgerTitle"), body: tx("ledgerBody"),
      principles: [
        { title: tx("ledgerMorningTitle"), body: tx("ledgerMorningBody") },
        { title: tx("ledgerBatteryTitle"), body: tx("ledgerBatteryBody") },
        { title: tx("ledgerAfterglowTitle"), body: tx("ledgerAfterglowBody") },
      ],
      segmentsTitle: tx("ledgerSegmentsTitle"), segmentsBody: tx("ledgerSegmentsBody"),
      labelsTitle: tx("ledgerLanguageTitle"), labelsBody: tx("ledgerLanguageBody"), basePer30: tx("ledgerBasePer30"),
      regulationCap: energy("modelV2.regulationCap"),
      startCharge: TIDE_EXAMPLE_START_CHARGE,
      endCharge: projectTideExampleDay("birthdayBuffered").endCharge,
      morningPenalty: projectTideExampleDay("birthdayBuffered").morningPenalty,
    },
    twoAxis: {
      eyebrow: tx("twoAxis.eyebrow"), title: tx("twoAxis.title"), body: tx("twoAxis.body"), rule: tx("twoAxis.rule"),
      startQuestion: energy("twoAxis.startQuestion", { childName: tx("twoAxis.child") }),
      batteryQuestion: energy("twoAxis.batteryQuestion", { childName: tx("twoAxis.child") }),
      feels: START_FEEL_ORDER.map((value) => energy(`twoAxis.feel.${value}`)),
      batteries: AFTER_BATTERY_ORDER.map((value) => energy(`twoAxis.battery.${value}`)),
      exampleHeading: tx("twoAxis.exampleHeading"), exampleNote: tx("twoAxis.exampleNote"),
      examples: ([
        { key: "birthday", feel: "loves", battery: "empty" },
        { key: "bath", feel: "meltdown", battery: "charged" },
        { key: "homework", feel: "resists", battery: "tired" },
        { key: "trampoline", feel: "loves", battery: "charged" },
      ] as const).map((example) => ({
        title: tx(`twoAxis.examples.${example.key}`),
        feel: energy(`twoAxis.feel.${example.feel}`),
        battery: energy(`twoAxis.battery.${example.battery}`),
        result: resolveTwoAxis(example),
      })),
    },
    booking: {
      eyebrow: tx("bookingGuide.eyebrow"), title: tx("bookingGuide.title"), body: tx("bookingGuide.body"),
      transitionTitle: tx("transition.title"), transitionBody: tx("transition.body"),
      transitionValues: [TRANSITION_COST.resists, TRANSITION_COST.meltdown],
      morningTitle: tx("morningCarry.title"), morningBody: tx("morningCarry.body"),
      morningLines: [tx("morningCarry.line1"), tx("morningCarry.line2"), tx("morningCarry.line3")],
    },
    example: {
      eyebrow: tx("exampleEyebrow"), title: tx("exampleTitle"), body: tx("exampleBody"), note: tx("chartNote"), boundary: tx("exampleBoundary"),
      itemLabels: Object.fromEntries(["guests", "presents", "cake", "trampoline", "quiet-break"].map((id) => [id, tx(`exampleItems.${id}`)])),
      variants: variants.map((variant) => ({
        variant,
        short: tx(`exampleVariants.${variant}.short`),
        eyebrow: tx(`exampleVariants.${variant}.eyebrow`),
        title: tx(`exampleVariants.${variant}.title`),
        body: tx(`exampleVariants.${variant}.body`),
        items: TIDE_EXAMPLE_DAYS[variant],
        projection: projectTideExampleDay(variant),
        rows: tideExampleRows(variant),
        chart: tideExampleChartPoints(variant),
      })),
    },
    sequence: buildSequenceChapter(tx, studies),
    science: {
      eyebrow: tx("scienceEyebrow"), title: tx("scienceTitle"), body: tx("scienceBody"), boundary: tx("scienceBoundary"),
      expectedCount: TIDE_STUDY_ORDER.length,
      studies: TIDE_STUDY_ORDER.map((slug) => studies.find((study) => study.slug === slug)).filter((study): study is ScienceStudyPayload => Boolean(study)),
    },
    source: { eyebrow: tx("sourceEyebrow"), title: tx("sourceTitle"), body: tx("source"), disclaimer: tx("disclaimer") },
    constants: { regulationCap: ENERGY_MODEL_V2.regulationCapPer30Minutes },
  };
}

function buildSequenceChapter(tx: (key: string, options?: Record<string, unknown>) => string, studies: ScienceStudyPayload[]) {
  const label = (id: string) => tx(`exampleItems.${id}`);
  const variants = TIDE_SEQUENCE_VARIANTS.map((variant) => {
    const example = projectTideSequenceExample(variant);
    const { curve, patterns } = example;
    return {
      variant,
      short: tx(`sequence.variants.${variant}.short`),
      title: tx(`sequence.variants.${variant}.title`),
      body: tx(`sequence.variants.${variant}.body`),
      steps: example.items.map((item, index) => ({
        id: item.id,
        label: label(item.id),
        step: item.step,
        glyph: ENERGY_STEP_V2_GLYPH[item.step],
        minutes: item.durationMinutes ?? 30,
        delta: example.projection.points[index]?.delta ?? 0,
        charge: curve.points[index]?.charge ?? curve.startCharge,
        /** Connector to the NEXT step: a pinch point (two drains) or a buffer (calm after drain). */
        next: patterns.stacks.some((s) => s.firstId === item.id) ? ("pinch" as const) : patterns.bridges.some((b) => b.afterId === item.id) ? ("bridge" as const) : null,
        tipping: curve.tippingId === item.id,
      })),
      curve,
      trough: curve.trough?.charge ?? curve.startCharge,
      troughLabel: tx("sequence.trough", { value: curve.trough?.charge ?? curve.startCharge }),
      tips: Boolean(curve.tippingId),
      status: curve.tippingId ? tx("sequence.tips", { label: label(curve.tippingId) }) : tx("sequence.holds"),
    };
  });
  const reference = projectTideSequenceExample("bridged");
  return {
    eyebrow: tx("sequence.eyebrow"),
    title: tx("sequence.title"),
    body: tx("sequence.body"),
    quote: tx("sequence.quote"),
    chartLabel: tx("sequence.chartLabel"),
    floor: TIDE_SEQUENCE_FLOOR,
    floorLabel: tx("sequence.floor", { value: TIDE_SEQUENCE_FLOOR }),
    startCharge: TIDE_SEQUENCE_START_CHARGE,
    startLabel: tx("sequence.start", { value: TIDE_SEQUENCE_START_CHARGE }),
    startShort: tx("sequence.startShort"),
    bridgeDelta: SEQUENCE_BRIDGE_DELTA,
    pinch: tx("sequence.pinch"),
    bridge: tx("sequence.bridge"),
    same: tx("sequence.same", { value: reference.curve.endCharge, afterglow: reference.projection.morningPenalty }),
    boundary: tx("sequence.boundary"),
    minutesLabel: (value: number) => tx("sequence.minutes", { value }),
    variants,
    learn: {
      eyebrow: tx("sequence.learnEyebrow"),
      title: tx("sequence.learnTitle"),
      body: tx("sequence.learnBody"),
      steps: objectList(tx("sequence.learnSteps", { returnObjects: true })),
    },
    scienceNote: tx("sequence.scienceNote"),
    studies: TIDE_SEQUENCE_STUDIES.map((slug) => studies.find((study) => study.slug === slug)).filter((study): study is ScienceStudyPayload => Boolean(study)),
  };
}

export type TideDocument = ReturnType<typeof buildTideDocument>;
export type TideSequenceDocument = TideDocument["sequence"];
export type TideLevelDocument = TideDocument["levels"]["items"][number] & { step: EnergyStepV2 };