import { describe, expect, it } from "vitest";

import { buildTideDocument, hasCompleteTideStudies, TIDE_SEQUENCE_STUDIES, TIDE_STUDY_ORDER } from "./tideDocument";

describe("buildTideDocument", () => {
  it("keeps the German article and PDF values on the shared energy model", () => {
    const document = buildTideDocument("de");

    expect(document.hero.title).toBe("Das Gezeiten-Modell");
    expect(document.wave.beats).toHaveLength(4);
    expect(document.paradox.rules).toHaveLength(4);
    expect(document.levels.items.map((item) => item.delta)).toEqual([18, 9, 0, -9, -18]);
    expect(document.booking.transitionValues).toEqual([-3, -6]);
    expect(document.example.itemLabels.guests).toBe("Gäste kommen");
    expect(document.meta.fileName).toBe("elija-os-gezeiten-modell.pdf");
    expect(document.meta.sourceRoot).toBe("https://elija.life");
    expect(document.science.expectedCount).toBe(7);
  });

  it("keeps the English export localized and curates studies in the declared order", () => {
    const studies = [...TIDE_STUDY_ORDER].reverse().map((slug) => ({ slug })) as never[];
    const document = buildTideDocument("en", studies);

    expect(document.hero.title).toBe("The Tide Model");
    expect(document.science.studies.map((study) => study.slug)).toEqual(TIDE_STUDY_ORDER);
    expect(document.meta.sourceUrl).toBe("https://elija.life/energie?lang=en");
    expect(document.meta.fileName).toBe("elija-os-tide-model.pdf");
  });

  it("requires every one of the seven curated studies before exporting", () => {
    const complete = TIDE_STUDY_ORDER.map((slug) => ({ slug })) as never[];
    expect(hasCompleteTideStudies(complete)).toBe(true);
    expect(hasCompleteTideStudies(complete.slice(0, 6))).toBe(false);
  });

  it("ships the order chapter to article and PDF from the same model numbers", () => {
    const de = buildTideDocument("de").sequence;
    expect(de.floor).toBe(34);
    expect(de.bridgeDelta).toBe(9);
    expect(de.floorLabel).toBe("Kippgrenze 34 %");
    const [stacked, bridged] = de.variants;
    expect(stacked.steps.map((s) => s.label)).toEqual(["Schule", "Einkaufen", "Hausaufgaben", "Trampolin nach eigenem Rhythmus"]);
    expect(stacked.steps.map((s) => s.charge)).toEqual([44, 35, 26, 41]);
    expect(stacked.steps.map((s) => s.next)).toEqual(["pinch", "pinch", "bridge", null]);
    expect(stacked.status).toBe("Kippt bei „Hausaufgaben“");
    expect(bridged.steps.map((s) => s.next)).toEqual(["bridge", null, "pinch", null]);
    expect(bridged.tips).toBe(false);
    expect(bridged.trough).toBe(41);
    expect(de.same).toBe("Abends beide 41 % · Nachhall für morgen beide −6 %");
    expect(de.learn.steps).toHaveLength(4);
  });

  it("keeps the English order chapter complete and cites only existing studies", () => {
    const studies = [...TIDE_STUDY_ORDER].map((slug) => ({ slug })) as never[];
    const en = buildTideDocument("en", studies).sequence;
    expect(en.title).toBe("Same activities. Different order. A different day.");
    expect(en.learn.steps.map((s) => s.title)).toEqual(["Observe", "Recognise", "Grow with you", "See it live"]);
    expect(en.studies.map((s) => s.slug)).toEqual([...TIDE_SEQUENCE_STUDIES]);
    expect(TIDE_SEQUENCE_STUDIES.every((slug) => (TIDE_STUDY_ORDER as readonly string[]).includes(slug))).toBe(true);
  });
});
