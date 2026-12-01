import { describe, expect, it } from "vitest";
import {
  LEARNING_RULES,
  blockedArchetypes,
  dayKindFor,
  judgeLivedDay,
  learnedTemplateName,
  livedSteps,
  mayRepickDay,
  planTemplateLearning,
  rankTemplatesForDay,
  readTemplatePickNote,
  rowsEditedAfterPick,
  shouldShowTemplatePickNote,
  writeTemplatePickNote,
  type DayTemplatePickNote,
  type LivedRow,
  type PickCandidate,
} from "./templateLearning";

let seq = 0;
const row = (over: Partial<LivedRow> = {}): LivedRow => ({
  id: `r${++seq}`,
  position: seq,
  parentItemId: null,
  isRoutine: false,
  isDeleted: false,
  completedAt: "2026-11-12T08:00:00Z",
  childVetoedAt: null,
  source: "manual",
  carriedFromNight: false,
  ...over,
});
const doneDay = (n: number) => Array.from({ length: n }, () => row());

describe("lived day", () => {
  it("five done steps make a lived day", () => {
    expect(judgeLivedDay(doneDay(5)).ok).toBe(true);
  });
  it("four done steps are too few to learn from", () => {
    expect(judgeLivedDay(doneDay(4)).ok).toBe(false);
  });
  it("less than 60 % done is not learned (sick day, chaos)", () => {
    const rows = [...doneDay(5), ...Array.from({ length: 4 }, () => row({ completedAt: null }))];
    const v = judgeLivedDay(rows);
    expect(v.share).toBeCloseTo(5 / 9);
    expect(v.ok).toBe(false);
  });
  it("vetoed, calendar and carried bedtime rows never become template steps", () => {
    const rows = [
      ...doneDay(5),
      row({ childVetoedAt: "2026-11-12T09:00:00Z", isDeleted: true }),
      row({ source: "calendar" }),
      row({ carriedFromNight: true }),
    ];
    expect(livedSteps(rows)).toHaveLength(5);
  });
  it("routine containers are flattened in place, steps keep their order", () => {
    const first = row({ position: 1 });
    const container = row({ position: 2, isRoutine: true, completedAt: null });
    const a = row({ position: 0, parentItemId: container.id });
    const b = row({ position: 1, parentItemId: container.id });
    const last = row({ position: 3 });
    expect(livedSteps([last, b, container, a, first]).map((r) => r.id)).toEqual([
      first.id,
      a.id,
      b.id,
      last.id,
    ]);
  });
  it("the same activity several times a day stays several steps", () => {
    const meals = [row({ id: "eat1" }), row({ id: "eat2" }), row({ id: "eat3" }), ...doneDay(2)];
    expect(livedSteps(meals)).toHaveLength(5);
  });
});

describe("what to learn", () => {
  const thu = "2026-11-12"; // Thursday
  const thuBefore = "2026-11-05";
  it("learns an uncovered archetype from its most recent lived day", () => {
    const plan = planTemplateLearning({
      days: [
        { date: thuBefore, dayType: "standard", rows: doneDay(6) },
        { date: thu, dayType: "standard", rows: doneDay(7) },
      ],
      templates: [],
      today: "2026-11-18",
    });
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ archetype: "standard:thu", sourceDate: thu, weekday: "thu" });
    expect(plan[0].steps).toHaveLength(7);
  });
  it("never learns over a parent's own template for that weekday and day type", () => {
    const plan = planTemplateLearning({
      days: [{ date: thu, dayType: "standard", rows: doneDay(7) }],
      templates: [{ id: "t", dayType: "standard", weekdays: ["thu"], isActive: true }],
      today: "2026-11-18",
    });
    expect(plan).toEqual([]);
  });
  it("an inactive template does not cover the archetype", () => {
    const plan = planTemplateLearning({
      days: [{ date: thu, dayType: "standard", rows: doneDay(7) }],
      templates: [{ id: "t", dayType: "standard", weekdays: ["thu"], isActive: false }],
      today: "2026-11-18",
    });
    expect(plan).toHaveLength(1);
  });
  it("school day and holiday on the same weekday are different archetypes", () => {
    const plan = planTemplateLearning({
      days: [{ date: thu, dayType: "holiday_home", rows: doneDay(7) }],
      templates: [{ id: "t", dayType: "standard", weekdays: ["thu"], isActive: true }],
      today: "2026-11-18",
    });
    expect(plan.map((p) => p.archetype)).toEqual(["holiday_home:thu"]);
  });
  it("today is never learned — it is not lived yet", () => {
    const plan = planTemplateLearning({
      days: [{ date: "2026-11-18", dayType: "standard", rows: doneDay(9) }],
      templates: [],
      today: "2026-11-18",
    });
    expect(plan).toEqual([]);
  });
  it("a deleted learned template blocks its archetype for 60 days", () => {
    const blocked = blockedArchetypes(
      [{ archetype: "standard:thu", deletedAt: "2026-11-01T10:00:00Z" }],
      "2026-11-18",
    );
    expect(blocked.has("standard:thu")).toBe(true);
    expect(
      blockedArchetypes(
        [{ archetype: "standard:thu", deletedAt: "2026-09-01T10:00:00Z" }],
        "2026-11-18",
      ).size,
    ).toBe(0);
    const plan = planTemplateLearning({
      days: [{ date: thu, dayType: "standard", rows: doneDay(7) }],
      templates: [],
      blockedArchetypes: blocked,
      today: "2026-11-18",
    });
    expect(plan).toEqual([]);
  });
  it("learns at most three new templates per run", () => {
    const dates = ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13"];
    const plan = planTemplateLearning({
      days: dates.map((date) => ({ date, dayType: "standard", rows: doneDay(6) })),
      templates: [],
      today: "2026-11-18",
    });
    expect(plan).toHaveLength(LEARNING_RULES.maxNewPerRun);
    expect(plan[0].sourceDate).toBe("2026-11-13");
  });
});

describe("names", () => {
  it("weekday plus day kind, unique", () => {
    expect(dayKindFor("standard", "sat")).toBe("weekend");
    expect(learnedTemplateName("thu", "standard", "de", [])).toBe("Donnerstag · Schultag");
    expect(learnedTemplateName("thu", "standard", "de", ["Donnerstag · Schultag"])).toBe(
      "Donnerstag · Schultag 2",
    );
    expect(learnedTemplateName("sat", "holiday_home", "en", [])).toBe("Saturday · Holiday at home");
  });
});

const cand = (over: Partial<PickCandidate>): PickCandidate => ({
  id: over.name ?? "x",
  name: "x",
  dayType: "standard",
  weekdays: [],
  learned: false,
  parentChoices: 0,
  ...over,
});

describe("which template fits a day", () => {
  it("an exact weekday template wins over a week-part fallback", () => {
    const pick = rankTemplatesForDay(
      [
        cand({ name: "MO-FR", weekdays: ["mon", "tue", "wed", "thu", "fri"] }),
        cand({ name: "SA", weekdays: ["sat"] }),
      ],
      "thu",
      "standard",
    );
    expect(pick).toMatchObject({ templateName: "MO-FR", match: "exact", ambiguous: false });
  });
  it("without an exact template a weekday borrows a weekday template, not the weekend one", () => {
    const pick = rankTemplatesForDay(
      [cand({ name: "SA", weekdays: ["sat"] }), cand({ name: "MO", weekdays: ["mon"] })],
      "thu",
      "standard",
    );
    expect(pick).toMatchObject({ templateName: "MO", match: "week_part" });
  });
  it("other day types never match", () => {
    expect(
      rankTemplatesForDay(
        [cand({ name: "Ferien", dayType: "holiday_home", weekdays: ["thu"] })],
        "thu",
        "standard",
      ),
    ).toBeNull();
  });
  it("two exact variants without a clear parent preference: the specific one is picked and the bear asks", () => {
    const pick = rankTemplatesForDay(
      [
        cand({
          name: "MO-FR Ferien",
          dayType: "holiday_home",
          weekdays: ["mon", "tue", "wed", "thu", "fri"],
        }),
        cand({ name: "DO Feiertag", dayType: "holiday_home", weekdays: ["thu"] }),
      ],
      "thu",
      "holiday_home",
    );
    expect(pick).toMatchObject({
      templateName: "DO Feiertag",
      ambiguous: true,
      alternatives: [{ id: "MO-FR Ferien", name: "MO-FR Ferien" }],
    });
  });
  it("after two clear parent choices the bear stops asking and follows the parent", () => {
    const pick = rankTemplatesForDay(
      [
        cand({
          name: "MO-FR Ferien",
          dayType: "holiday_home",
          weekdays: ["mon", "tue", "wed", "thu", "fri"],
          parentChoices: 2,
        }),
        cand({ name: "DO Feiertag", dayType: "holiday_home", weekdays: ["thu"] }),
      ],
      "thu",
      "holiday_home",
    );
    expect(pick).toMatchObject({ templateName: "MO-FR Ferien", ambiguous: false });
  });
  it("one parent choice is not yet clear — still asks", () => {
    const pick = rankTemplatesForDay(
      [
        cand({ name: "A", weekdays: ["thu"], parentChoices: 1 }),
        cand({ name: "B", weekdays: ["thu"] }),
      ],
      "thu",
      "standard",
    );
    expect(pick).toMatchObject({ templateName: "A", ambiguous: true });
  });
  it("the parent's own template beats a learned one of the same fit", () => {
    const pick = rankTemplatesForDay(
      [
        cand({ name: "Gelernt", weekdays: ["thu"], learned: true }),
        cand({ name: "Eigene", weekdays: ["thu"] }),
      ],
      "thu",
      "standard",
    );
    expect(pick?.templateName).toBe("Eigene");
  });
});

describe("bear note on the day", () => {
  const base: DayTemplatePickNote = {
    templateId: "t1",
    templateName: "Donnerstag · Schultag",
    match: "exact",
    learned: true,
    ambiguous: false,
    alternatives: [],
    by: "bear",
    learnedFromDate: "2026-11-12",
    pickedAt: "2026-11-18T03:10:00Z",
    ackedAt: null,
  };
  it("round-trips through day metadata without losing other keys", () => {
    const meta = writeTemplatePickNote({ template_auto_update: { ids: ["a"] } }, base);
    expect(meta.template_auto_update).toEqual({ ids: ["a"] });
    expect(readTemplatePickNote(meta)).toEqual(base);
  });
  it("speaks for learned, borrowed or unclear picks — silent for a plain exact parent template", () => {
    expect(shouldShowTemplatePickNote(base)).toBe(true);
    expect(shouldShowTemplatePickNote({ ...base, learned: false })).toBe(false);
    expect(shouldShowTemplatePickNote({ ...base, learned: false, match: "week_part" })).toBe(true);
    expect(shouldShowTemplatePickNote({ ...base, learned: false, ambiguous: true })).toBe(true);
    expect(shouldShowTemplatePickNote({ ...base, ackedAt: "2026-11-18T07:00:00Z" })).toBe(false);
    expect(shouldShowTemplatePickNote({ ...base, by: "parent" })).toBe(false);
  });
  it("only an untouched, unacknowledged bear pick may be rebuilt with another template", () => {
    expect(mayRepickDay(base, true, "t2")).toBe(true);
    expect(mayRepickDay(base, true, "t1")).toBe(false);
    expect(mayRepickDay(base, false, "t2")).toBe(false);
    expect(mayRepickDay({ ...base, by: "parent" }, true, "t2")).toBe(false);
    expect(mayRepickDay({ ...base, ackedAt: "x" }, true, "t2")).toBe(false);
    expect(mayRepickDay(null, true, "t2")).toBe(false);
  });
  it("a row edited after the bear's pick marks the day as touched; the copy itself does not", () => {
    const picked = "2026-11-18T03:10:00Z";
    expect(rowsEditedAfterPick([{ updated_at: "2026-11-18T03:10:20Z" }], picked)).toBe(false);
    expect(
      rowsEditedAfterPick(
        [{ updated_at: "2026-11-18T03:10:20Z" }, { updated_at: "2026-11-18T07:45:00Z" }],
        picked,
      ),
    ).toBe(true);
    expect(rowsEditedAfterPick([{ updated_at: null }], picked)).toBe(false);
    expect(rowsEditedAfterPick([{ updated_at: "2026-11-18T03:11:00Z" }], "")).toBe(true);
  });
});
