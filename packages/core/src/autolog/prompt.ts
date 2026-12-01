/**
 * autolog/prompt — "the day asks, it never demands".
 *
 * An activity can carry ONE question. It is asked in the moment the activity is
 * ticked off, because that is the only moment when the answer is still cheap and
 * true. Nothing here is mandatory, nothing blocks, nothing turns red: a question
 * that goes unanswered simply leaves a quiet place in the plan a parent can tap
 * later.
 *
 * Pure: which question, which answer shape, and which chip may pulse. The copy
 * lives in i18n, the tiles come from the family's own lists.
 */

export type AutoLogKind = "food" | "weight" | "medication" | "sleep" | "bowel" | "note";

/** How the answer is given — decides which control the drawer renders. */
/** Every question the day can ask, in the order the editor offers them. */
export const AUTOLOG_KINDS: readonly AutoLogKind[] = [
  "food",
  "weight",
  "medication",
  "sleep",
  "bowel",
  "note",
];

export type AutoLogAnswerShape = "tiles" | "number" | "scale" | "text";

export type AutoLogPrompt = {
  kind: AutoLogKind;
  /** i18n key of the bear's question, e.g. `live:autolog.question.food`. */
  questionKey: string;
  shape: AutoLogAnswerShape;
  /** Several answers per question (three foods, two medicines). */
  multiple: boolean;
};

const PROMPTS: Record<AutoLogKind, AutoLogPrompt> = {
  food: { kind: "food", questionKey: "live:autolog.question.food", shape: "tiles", multiple: true },
  weight: {
    kind: "weight",
    questionKey: "live:autolog.question.weight",
    shape: "number",
    multiple: false,
  },
  medication: {
    kind: "medication",
    questionKey: "live:autolog.question.medication",
    shape: "tiles",
    multiple: true,
  },
  sleep: {
    kind: "sleep",
    questionKey: "live:autolog.question.sleep",
    shape: "scale",
    multiple: false,
  },
  bowel: {
    kind: "bowel",
    questionKey: "live:autolog.question.bowel",
    shape: "scale",
    multiple: false,
  },
  note: { kind: "note", questionKey: "live:autolog.question.note", shape: "text", multiple: false },
};

export type AutoLogConcept = {
  autologKind?: string | null;
  autologEnabled?: boolean | null;
};

export type AutoLogFamilySettings = {
  /** Family switch; off means no activity ever asks. */
  autologEnabled?: boolean | null;
};

/**
 * The question an activity asks when it is ticked off — or `null` when it asks
 * nothing. Both switches must allow it: the family's and the activity's.
 */
export function resolveAutoLogPrompt(
  concept: AutoLogConcept | null | undefined,
  settings: AutoLogFamilySettings | null | undefined = null,
): AutoLogPrompt | null {
  if (settings && settings.autologEnabled === false) return null;
  if (!concept) return null;
  if (concept.autologEnabled === false) return null;
  const kind = (concept.autologKind ?? "").trim() as AutoLogKind;
  return PROMPTS[kind] ?? null;
}

export function autoLogPrompt(kind: AutoLogKind): AutoLogPrompt {
  return PROMPTS[kind];
}

/* ------------------------------------------------------------------ */
/* Curated once, valid everywhere                                      */
/* ------------------------------------------------------------------ */

/**
 * The founder curates "a meal asks what was eaten" ONCE, in the shared
 * vocabulary. A family that never touched the setting inherits it; a family
 * that decided for itself keeps its decision — including the explicit "asks
 * nothing", which is stored as `AUTOLOG_NONE` so it can be told apart from
 * "never decided".
 */
export const AUTOLOG_NONE = "none";

/**
 * Every value `activity_concepts.autolog_kind` may hold besides NULL. The DB
 * check constraint mirrors this list exactly — it once omitted `none`, so
 * choosing "asks nothing" was silently rejected by the database.
 */
export const AUTOLOG_STORABLE_KINDS: readonly string[] = [AUTOLOG_NONE, ...AUTOLOG_KINDS];

export function effectiveAutoLogKind(
  familyValue: string | null | undefined,
  registryDefault: string | null | undefined,
): AutoLogKind | null {
  const own = (familyValue ?? "").trim();
  if (own === AUTOLOG_NONE) return null;
  if ((AUTOLOG_KINDS as readonly string[]).includes(own)) return own as AutoLogKind;
  const inherited = (registryDefault ?? "").trim();
  return (AUTOLOG_KINDS as readonly string[]).includes(inherited)
    ? (inherited as AutoLogKind)
    : null;
}

/* ------------------------------------------------------------------ */
/* Idle close and the single pulsing chip                              */
/* ------------------------------------------------------------------ */

/** Default calm self-close of the child's drawer, in seconds. */
export const AUTOLOG_IDLE_CLOSE_SECONDS = 18;

export function autoLogIdleCloseMs(configured?: number | null): number {
  const seconds =
    typeof configured === "number" && configured >= 5 && configured <= 120
      ? configured
      : AUTOLOG_IDLE_CLOSE_SECONDS;
  return seconds * 1000;
}

/** How long a skipped question keeps drawing attention. */
export const AUTOLOG_PULSE_MS = 90_000;

/**
 * At most ONE chip pulses at a time — the most recent one — and it stops on its
 * own. Everything else stays a calm chip, so the plan never turns into a wall of
 * blinking reminders (the mistake the bear chat made).
 */
export function shouldPulseAutoLogChip(input: {
  chipId: string;
  newestChipId: string | null;
  ageMs: number;
  answered?: boolean;
}): boolean {
  if (input.answered) return false;
  if (input.chipId !== input.newestChipId) return false;
  return input.ageMs >= 0 && input.ageMs < AUTOLOG_PULSE_MS;
}
