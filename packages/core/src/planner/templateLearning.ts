/**
 * Template learning — rule-based, no AI.
 *
 * Elija OS turns days a family really lived into day templates, keyed by the
 * day's archetype (weekday + day type). Rules (PO 2026-11-18):
 *   - A lived day counts only when enough steps were really done.
 *   - A template is learned only for an archetype no active template covers,
 *     so a parent's own template is never replaced or duplicated.
 *   - An archetype whose learned template the parent deleted is not
 *     re-learned for a while — "no" is a decision, not noise.
 *   - Several matching templates are ranked deterministically; when the
 *     parent has not clearly preferred one, the bear asks instead of guessing.
 *
 * Everything here is pure so the rules are tested once and shared by the
 * server job, the rolling horizon and the bear's day note.
 */

export type WeekdayKey = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";
export type LearnDayType = "standard" | "holiday_home" | "holiday_trip" | "holiday_transit";
/** How the parent reads a day: school day, weekend, or a holiday kind. */
export type DayKind = "school" | "weekend" | "holiday_home" | "holiday_trip" | "holiday_transit";

export const WEEKDAYS: readonly WeekdayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export const LEARNING_RULES = {
  /** Days looked back on when learning. */
  windowDays: 28,
  /** Fewer done steps than this is not a "lived day" (sick day, travel chaos). */
  minLivedSteps: 5,
  /** Share of the day's planned steps that must be done. */
  minDoneShare: 0.6,
  /** A deleted learned template blocks its archetype for this many days. */
  relearnBlockDays: 60,
  /** At most this many new templates per daily run — growth stays calm. */
  maxNewPerRun: 3,
  /** A parent must prefer one variant this many times more before the bear stops asking. */
  clearPreferenceMargin: 2,
} as const;

export function weekdayOf(isoDate: string): WeekdayKey {
  return WEEKDAYS[new Date(`${isoDate}T12:00:00Z`).getUTCDay()];
}

export function isWeekend(weekday: WeekdayKey): boolean {
  return weekday === "sat" || weekday === "sun";
}

export function dayKindFor(dayType: string | null | undefined, weekday: WeekdayKey): DayKind {
  if (dayType === "holiday_home" || dayType === "holiday_trip" || dayType === "holiday_transit")
    return dayType;
  return isWeekend(weekday) ? "weekend" : "school";
}

export function archetypeKey(weekday: WeekdayKey, dayType: string | null | undefined): string {
  return `${dayType || "standard"}:${weekday}`;
}

export function parseWeekdays(value: string | null | undefined): WeekdayKey[] {
  return String(value ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is WeekdayKey => (WEEKDAYS as readonly string[]).includes(s));
}

// ─── Lived days ──────────────────────────────────────────────────────────────

export type LivedRow = {
  id: string;
  position: number;
  parentItemId: string | null;
  isRoutine: boolean;
  isDeleted: boolean;
  completedAt: string | null;
  childVetoedAt: string | null;
  source: string | null;
  /** Bedtime card carried over from the previous evening — not this day's plan. */
  carriedFromNight: boolean;
};

const notPlanOfTheDay = (r: LivedRow) => r.source === "calendar" || r.carriedFromNight;

/**
 * The day in the order it was lived, routines flattened in place (older days
 * still carry routine containers; their steps are the real activities).
 */
export function flattenDay<T extends LivedRow>(rows: readonly T[]): T[] {
  const children = new Map<string, T[]>();
  for (const r of rows) {
    if (!r.parentItemId) continue;
    const list = children.get(r.parentItemId) ?? [];
    list.push(r);
    children.set(r.parentItemId, list);
  }
  const top = rows.filter((r) => !r.parentItemId).sort((a, b) => a.position - b.position);
  const out: T[] = [];
  for (const r of top) {
    if (r.isRoutine) {
      out.push(
        ...(children.get(r.id) ?? [])
          .sort((a, b) => a.position - b.position)
          .filter((c) => !c.isRoutine),
      );
    } else {
      out.push(r);
    }
  }
  return out;
}

export type LivedDayVerdict = { ok: boolean; done: number; planned: number; share: number };

/** Did the family really live this day? Done steps / the day's own plan. */
export function judgeLivedDay(rows: readonly LivedRow[]): LivedDayVerdict {
  const flat = flattenDay(rows).filter((r) => !notPlanOfTheDay(r));
  // A vetoed step was part of the plan, even when the veto removed it.
  const planned = flat.filter((r) => !r.isDeleted || r.childVetoedAt).length;
  const done = flat.filter((r) => !r.isDeleted && r.completedAt && !r.childVetoedAt).length;
  const share = planned ? done / planned : 0;
  return {
    ok: done >= LEARNING_RULES.minLivedSteps && share >= LEARNING_RULES.minDoneShare,
    done,
    planned,
    share,
  };
}

/** The steps a learned template is built from: done, not vetoed, the day's own plan. */
export function livedSteps<T extends LivedRow>(rows: readonly T[]): T[] {
  return flattenDay(rows).filter(
    (r) => !r.isDeleted && r.completedAt && !r.childVetoedAt && !notPlanOfTheDay(r),
  );
}

// ─── What to learn ───────────────────────────────────────────────────────────

export type LearningDay<T extends LivedRow = LivedRow> = {
  date: string;
  dayType: string | null;
  rows: T[];
};
export type CoverageTemplate = {
  id: string;
  dayType: string;
  weekdays: WeekdayKey[];
  isActive: boolean;
};
export type LearningPlan<T extends LivedRow = LivedRow> = {
  archetype: string;
  weekday: WeekdayKey;
  dayType: LearnDayType;
  sourceDate: string;
  steps: T[];
  verdict: LivedDayVerdict;
};

export function isArchetypeCovered(
  templates: readonly CoverageTemplate[],
  weekday: WeekdayKey,
  dayType: string,
): boolean {
  return templates.some((t) => t.isActive && t.dayType === dayType && t.weekdays.includes(weekday));
}

/**
 * Which templates to learn now: for every uncovered, unblocked archetype the
 * most recent lived day before today. Newest first, capped per run.
 */
export function planTemplateLearning<T extends LivedRow>(input: {
  days: readonly LearningDay<T>[];
  templates: readonly CoverageTemplate[];
  blockedArchetypes?: ReadonlySet<string>;
  today: string;
}): LearningPlan<T>[] {
  const best = new Map<string, LearningPlan<T>>();
  for (const day of input.days) {
    if (day.date >= input.today) continue;
    const weekday = weekdayOf(day.date);
    const dayType = (day.dayType || "standard") as LearnDayType;
    const key = archetypeKey(weekday, dayType);
    if (input.blockedArchetypes?.has(key)) continue;
    if (isArchetypeCovered(input.templates, weekday, dayType)) continue;
    const verdict = judgeLivedDay(day.rows);
    if (!verdict.ok) continue;
    const prev = best.get(key);
    if (prev && prev.sourceDate >= day.date) continue;
    best.set(key, {
      archetype: key,
      weekday,
      dayType,
      sourceDate: day.date,
      steps: livedSteps(day.rows),
      verdict,
    });
  }
  return [...best.values()]
    .sort((a, b) =>
      a.sourceDate < b.sourceDate
        ? 1
        : a.sourceDate > b.sourceDate
          ? -1
          : a.archetype.localeCompare(b.archetype),
    )
    .slice(0, LEARNING_RULES.maxNewPerRun);
}

/** Archetypes whose learned template a parent deleted recently. */
export function blockedArchetypes(
  deleted: ReadonlyArray<{ archetype: string | null; deletedAt: string | null }>,
  today: string,
): Set<string> {
  const limit =
    new Date(`${today}T12:00:00Z`).getTime() - LEARNING_RULES.relearnBlockDays * 86_400_000;
  const out = new Set<string>();
  for (const d of deleted) {
    if (!d.archetype || !d.deletedAt) continue;
    if (new Date(d.deletedAt).getTime() >= limit) out.add(d.archetype);
  }
  return out;
}

const WEEKDAY_NAMES: Record<"de" | "en", Record<WeekdayKey, string>> = {
  de: {
    mon: "Montag",
    tue: "Dienstag",
    wed: "Mittwoch",
    thu: "Donnerstag",
    fri: "Freitag",
    sat: "Samstag",
    sun: "Sonntag",
  },
  en: {
    mon: "Monday",
    tue: "Tuesday",
    wed: "Wednesday",
    thu: "Thursday",
    fri: "Friday",
    sat: "Saturday",
    sun: "Sunday",
  },
};
const KIND_NAMES: Record<"de" | "en", Record<DayKind, string>> = {
  de: {
    school: "Schultag",
    weekend: "Wochenende",
    holiday_home: "Ferien zu Hause",
    holiday_trip: "Ferien unterwegs",
    holiday_transit: "Reisetag",
  },
  en: {
    school: "School day",
    weekend: "Weekend",
    holiday_home: "Holiday at home",
    holiday_trip: "Holiday trip",
    holiday_transit: "Travel day",
  },
};

/** "Donnerstag · Schultag" — unique within the family's template names. */
export function learnedTemplateName(
  weekday: WeekdayKey,
  dayType: string,
  language: string | null | undefined,
  existingNames: Iterable<string>,
): string {
  const lang = language === "en" ? "en" : "de";
  const base = `${WEEKDAY_NAMES[lang][weekday]} · ${KIND_NAMES[lang][dayKindFor(dayType, weekday)]}`;
  const taken = new Set([...existingNames].map((n) => n.trim().toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; i < 50; i += 1) {
    const name = `${base} ${i}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
  return `${base} ${Date.now()}`;
}

// ─── Which template fits a day ───────────────────────────────────────────────

export type PickCandidate = {
  id: string;
  name: string;
  dayType: string;
  weekdays: WeekdayKey[];
  learned: boolean;
  /** How often a parent chose this template for this archetype. */
  parentChoices: number;
};
export type PickMatch = "exact" | "week_part" | "same_type";
export type TemplatePick = {
  templateId: string;
  templateName: string;
  match: PickMatch;
  learned: boolean;
  ambiguous: boolean;
  alternatives: Array<{ id: string; name: string }>;
};

function matchOf(c: PickCandidate, weekday: WeekdayKey): PickMatch {
  if (c.weekdays.includes(weekday)) return "exact";
  if (c.weekdays.some((w) => isWeekend(w) === isWeekend(weekday))) return "week_part";
  return "same_type";
}
const TIER: Record<PickMatch, number> = { exact: 0, week_part: 1, same_type: 2 };
const specificity = (c: PickCandidate) => (c.weekdays.length ? c.weekdays.length : 99);

/**
 * Deterministic template choice for (weekday, day type):
 * exact weekday > same part of the week > same day type; inside a tier the
 * parent's own choices win, then the more specific template, then the
 * parent's own template over a learned one, then the name.
 */
export function rankTemplatesForDay(
  candidates: readonly PickCandidate[],
  weekday: WeekdayKey,
  dayType: string,
): TemplatePick | null {
  const ofType = candidates.filter((c) => c.dayType === dayType);
  if (!ofType.length) return null;
  const ranked = ofType
    .map((c) => ({ c, match: matchOf(c, weekday) }))
    .sort(
      (a, b) =>
        TIER[a.match] - TIER[b.match] ||
        b.c.parentChoices - a.c.parentChoices ||
        specificity(a.c) - specificity(b.c) ||
        Number(a.c.learned) - Number(b.c.learned) ||
        a.c.name.localeCompare(b.c.name) ||
        a.c.id.localeCompare(b.c.id),
    );
  const top = ranked[0];
  const sameTier = ranked.filter((r) => r.match === top.match);
  const runnerUp = sameTier[1];
  const ambiguous =
    top.match === "exact" &&
    Boolean(runnerUp) &&
    top.c.parentChoices - runnerUp.c.parentChoices < LEARNING_RULES.clearPreferenceMargin;
  return {
    templateId: top.c.id,
    templateName: top.c.name,
    match: top.match,
    learned: top.c.learned,
    ambiguous,
    alternatives: sameTier.slice(1, 4).map((r) => ({ id: r.c.id, name: r.c.name })),
  };
}

// ─── The bear's note on a prepared day ───────────────────────────────────────

export type DayTemplatePickNote = TemplatePick & {
  by: "bear" | "parent";
  learnedFromDate: string | null;
  pickedAt: string;
  ackedAt: string | null;
};

export function readTemplatePickNote(metadata: unknown): DayTemplatePickNote | null {
  const n = (metadata as { template_pick?: Record<string, unknown> } | null)?.template_pick;
  if (!n || typeof n !== "object" || typeof n.template_id !== "string") return null;
  const alts = Array.isArray(n.alternatives) ? n.alternatives : [];
  return {
    templateId: n.template_id,
    templateName: typeof n.template_name === "string" ? n.template_name : "",
    match: n.match === "week_part" || n.match === "same_type" ? n.match : "exact",
    learned: n.learned === true,
    ambiguous: n.ambiguous === true,
    alternatives: alts
      .filter(
        (a): a is { id: string; name?: unknown } =>
          Boolean(a) && typeof (a as { id?: unknown }).id === "string",
      )
      .map((a) => ({ id: a.id, name: typeof a.name === "string" ? a.name : "" })),
    by: n.by === "parent" ? "parent" : "bear",
    learnedFromDate: typeof n.learned_from_date === "string" ? n.learned_from_date : null,
    pickedAt: typeof n.picked_at === "string" ? n.picked_at : "",
    ackedAt: typeof n.acked_at === "string" ? n.acked_at : null,
  };
}

export function writeTemplatePickNote(
  metadata: unknown,
  note: DayTemplatePickNote,
): Record<string, unknown> {
  const base =
    metadata && typeof metadata === "object" ? { ...(metadata as Record<string, unknown>) } : {};
  base.template_pick = {
    template_id: note.templateId,
    template_name: note.templateName,
    match: note.match,
    learned: note.learned,
    ambiguous: note.ambiguous,
    alternatives: note.alternatives,
    by: note.by,
    learned_from_date: note.learnedFromDate,
    picked_at: note.pickedAt,
    acked_at: note.ackedAt,
  };
  return base;
}

/** The bear speaks only when there is something to know: learned, borrowed or unclear. */
export function shouldShowTemplatePickNote(
  note: DayTemplatePickNote | null,
): note is DayTemplatePickNote {
  if (!note || note.by !== "bear" || note.ackedAt) return false;
  return note.learned || note.match !== "exact" || note.ambiguous;
}

/**
 * May the bear rebuild an already prepared day with a better template?
 * Only its own untouched, not yet acknowledged pick, and only for a
 * different template — a parent's apply or an edited day is never replaced.
 */
export function mayRepickDay(
  note: DayTemplatePickNote | null,
  untouched: boolean,
  nextTemplateId: string,
): boolean {
  if (!note || note.by !== "bear" || note.ackedAt) return false;
  return untouched && note.templateId !== nextTemplateId;
}

/** Grace for the bear's own template copy (insert + routine flattening). */
export const PICK_EDIT_GRACE_MS = 2 * 60 * 1000;

/**
 * Has a parent edited the day since the bear laid it out? A changed duration
 * or label keeps `source = template`, so the row clock is the only witness —
 * any row written after the pick (plus a short grace for the copy itself)
 * means "touched", and the bear keeps its hands off.
 */
export function rowsEditedAfterPick(
  rows: Array<{ updated_at?: string | null }>,
  pickedAt: string,
  graceMs: number = PICK_EDIT_GRACE_MS,
): boolean {
  const picked = Date.parse(pickedAt);
  if (!Number.isFinite(picked)) return true;
  return rows.some((r) => {
    const at = r.updated_at ? Date.parse(r.updated_at) : NaN;
    return Number.isFinite(at) && at > picked + graceMs;
  });
}
