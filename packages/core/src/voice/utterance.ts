/**
 * utterance — the bear's closed sentence kit.
 *
 * Every spoken line in Elija OS comes from this file. Nothing is generated
 * freely at runtime: the child must hear the SAME words in the SAME shape
 * every single day, otherwise the voice stops being a landmark and becomes
 * noise. A closed kit also means every clip can be produced once, cached and
 * replayed offline for free.
 */

export type VoiceLocale = "de" | "en";

/** Who is speaking — the bear (guide) or the child (talker). */
export type VoiceSpeaker = "bear" | "child";

export type UtteranceKind =
  /** "Garten ist fertig." — an activity was completed. */
  | "done"
  /** "Jetzt Auto fahren." — this is the active card. */
  | "now"
  /** "Danach Buch lesen." — directly after the active card. */
  | "next"
  /** "Später Buch lesen." — somewhere after the next one. */
  | "later"
  /** "Ich möchte nicht Auto fahren." — the child pressed the X. */
  | "refuse"
  /** "Ich brauche eine Pause bei Auto fahren." — the child opened Pause. */
  | "pause"
  /** "Ich mache mit Auto fahren weiter." — the child resumed the plan. */
  | "continue"
  /** "Ich brauche Hilfe bei Auto fahren." — the child opened the steps. */
  | "help"
  /** "Ich möchte Auto fahren später machen." — a flexible card moved back. */
  | "delay"
  /** "Ich möchte Matschepfütze springen." — the child picked something. */
  | "want"
  /** "Alles fertig. Gut gemacht." — the day is done. */
  | "dayDone"
  /** "Es ist noch Schlafenszeit." — night mode is on. */
  | "nightStill"
  /** "Noch zwei Minuten Garten." — the transition warning. */
  | "soonWarning"
  /** "Ich habe Pizza gegessen." — the child logged a food. */
  | "ate"
  /** "Ich habe nicht Pizza gegessen." — the child took that answer back. */
  | "notAte"
  /** "Ich habe Wasser getrunken." — the child logged a drink. */
  | "drank"
  /** "Ich habe nicht Wasser getrunken." — the child took that drink back. */
  | "notDrank"
  /** "Ich habe Medizin genommen." — the child logged a medicine. */
  | "tookMedicine"
  /** "Ich habe Medizin nicht genommen." — the child withdrew that answer. */
  | "notTookMedicine"
  /** The bear asks the optional question after a completed activity. */
  | "askFood"
  | "askWeight"
  | "askMedication"
  | "askSleep"
  | "askBowel"
  | "askNote";

/**
 * Kinds that carry an ACTIVITY label and are therefore pre-produced per
 * activity. The log answers (`ate`, `notAte`, `tookMedicine`) carry a food or
 * medicine name instead, so they are produced on demand, not in the day pack.
 */
export const LABELLED_KINDS: readonly UtteranceKind[] = [
  "done",
  "now",
  "next",
  "later",
  "refuse",
  "pause",
  "continue",
  "help",
  "delay",
  "want",
  "soonWarning",
];

/** The child's own voice is used for the talker lines only. */
export function speakerFor(kind: UtteranceKind): VoiceSpeaker {
  return kind === "refuse" ||
    kind === "pause" ||
    kind === "continue" ||
    kind === "help" ||
    kind === "delay" ||
    kind === "want" ||
    kind === "ate" ||
    kind === "notAte" ||
    kind === "drank" ||
    kind === "notDrank" ||
    kind === "tookMedicine" ||
    kind === "notTookMedicine"
    ? "child"
    : "bear";
}

const TEMPLATES: Record<VoiceLocale, Record<UtteranceKind, string>> = {
  de: {
    done: "{{label}} ist fertig.",
    now: "Jetzt {{label}}.",
    next: "Danach {{label}}.",
    later: "Später {{label}}.",
    refuse: "Ich möchte nicht {{label}}.",
    pause: "Ich brauche eine Pause bei {{label}}.",
    continue: "Ich mache mit {{label}} weiter.",
    help: "Ich brauche Hilfe bei {{label}}.",
    delay: "Ich möchte {{label}} später machen.",
    want: "Ich möchte {{label}}.",
    soonWarning: "Noch zwei Minuten {{label}}.",
    dayDone: "Alles fertig. Gut gemacht.",
    nightStill: "Es ist noch Schlafenszeit.",
    ate: "Ich habe {{label}} gegessen.",
    notAte: "Ich habe nicht {{label}} gegessen.",
    drank: "Ich habe {{label}} getrunken.",
    notDrank: "Ich habe nicht {{label}} getrunken.",
    tookMedicine: "Ich habe {{label}} genommen.",
    notTookMedicine: "Ich habe {{label}} nicht genommen.",
    askFood: "Was hast du gegessen?",
    askWeight: "Wie viel wiegst du?",
    askMedication: "Welche Medizin hast du genommen?",
    askSleep: "Wie hast du geschlafen?",
    askBowel: "Wie war dein Bauch?",
    askNote: "Möchtest du noch etwas sagen?",
  },
  en: {
    done: "{{label}} is done.",
    now: "Now {{label}}.",
    next: "After that {{label}}.",
    later: "Later {{label}}.",
    refuse: "I don't want {{label}}.",
    pause: "I need a break from {{label}}.",
    continue: "I am continuing with {{label}}.",
    help: "I need help with {{label}}.",
    delay: "I want to do {{label}} later.",
    want: "I want {{label}}.",
    soonWarning: "Two more minutes {{label}}.",
    dayDone: "All done. Well done.",
    nightStill: "It is still sleeping time.",
    ate: "I ate {{label}}.",
    notAte: "I did not eat {{label}}.",
    drank: "I drank {{label}}.",
    notDrank: "I did not drink {{label}}.",
    tookMedicine: "I took {{label}}.",
    notTookMedicine: "I did not take {{label}}.",
    askFood: "What did you eat?",
    askWeight: "How much do you weigh?",
    askMedication: "Which medicine did you take?",
    askSleep: "How did you sleep?",
    askBowel: "How did your tummy feel?",
    askNote: "Would you like to say anything else?",
  },
};

function cleanLabel(label: string | null | undefined): string {
  return (label ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/g, "")
    .trim();
}

/** Render one sentence. Returns `null` when a labelled kind has no label. */
export function buildSentence(
  kind: UtteranceKind,
  label: string | null | undefined,
  locale: VoiceLocale,
): string | null {
  const template = TEMPLATES[locale]?.[kind] ?? TEMPLATES.de[kind];
  if (!template) return null;
  if (!template.includes("{{label}}")) return template;
  const clean = cleanLabel(label);
  if (!clean) return null;
  return template.replace("{{label}}", clean);
}

/**
 * Is the tapped item the very next one, or further out?
 * Both indexes refer to the same upcoming list, `activeIndex` being the card
 * currently shown.
 */
export function relationFor(activeIndex: number, targetIndex: number): "now" | "next" | "later" {
  if (targetIndex <= activeIndex) return "now";
  if (targetIndex === activeIndex + 1) return "next";
  return "later";
}

export type UtteranceSpec = {
  kind: UtteranceKind;
  label: string | null;
  text: string;
  speaker: VoiceSpeaker;
  locale: VoiceLocale;
};

function spec(
  kind: UtteranceKind,
  label: string | null | undefined,
  locale: VoiceLocale,
): UtteranceSpec | null {
  const text = buildSentence(kind, label, locale);
  if (!text) return null;
  return { kind, label: cleanLabel(label) || null, text, speaker: speakerFor(kind), locale };
}

/** One-liner helper for the simple cases (done / want / refuse / …). */
export function utterance(
  kind: UtteranceKind,
  label: string | null | undefined,
  locale: VoiceLocale,
): UtteranceSpec[] {
  const single = spec(kind, label, locale);
  return single ? [single] : [];
}

/**
 * What the bear says when the child taps a card.
 *
 * Tapping the active card repeats "Jetzt X." Tapping a later card always
 * anchors the child in the present first: "Jetzt Garten. Danach Auto fahren."
 */
export function buildTapUtterances(
  input: {
    activeLabel: string | null | undefined;
    targetLabel?: string | null | undefined;
    relation: "now" | "next" | "later";
  },
  locale: VoiceLocale,
): UtteranceSpec[] {
  const now = spec("now", input.activeLabel, locale);
  const out: UtteranceSpec[] = [];
  if (now) out.push(now);
  if (input.relation !== "now") {
    const follow = spec(input.relation, input.targetLabel, locale);
    if (follow) out.push(follow);
  }
  return out;
}

/** The full clip list one activity label needs, for pre-generation. */
export function labelClipPlan(
  label: string,
  locale: VoiceLocale,
): Array<{ kind: UtteranceKind; text: string; speaker: VoiceSpeaker }> {
  const out: Array<{ kind: UtteranceKind; text: string; speaker: VoiceSpeaker }> = [];
  for (const kind of LABELLED_KINDS) {
    const text = buildSentence(kind, label, locale);
    if (text) out.push({ kind, text, speaker: speakerFor(kind) });
  }
  return out;
}
