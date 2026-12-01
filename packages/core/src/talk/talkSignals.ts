import type { TalkAreaId, TalkPhraseId } from "./talkBoard";

export type TalkUrgency = "normal" | "important" | "urgent";

/**
 * `delta` is a SIGNED number of energy points on the shared ladder
 * (see `TALK_ENERGY_LADDER`): minus drains, plus gives. A sentence never
 * invents an in-between value.
 */
export type TalkEnergyHint = {
  delta: number;
  reasonKey: string;
};

/** The only magnitudes a sentence may carry — same ladder as activities. */
export const TALK_ENERGY_LADDER = [9, 18, 30] as const;

/** Snap any number onto the ladder, keeping its sign. 0 ⇒ no booking. */
export function normalizeTalkEnergyPoints(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value === 0) return 0;
  const magnitude = Math.abs(value);
  let best = TALK_ENERGY_LADDER[0] as number;
  for (const step of TALK_ENERGY_LADDER) {
    if (Math.abs(step - magnitude) < Math.abs(best - magnitude)) best = step;
  }
  return value < 0 ? -best : best;
}

export type TalkSignal = {
  phraseId: TalkPhraseId;
  area: TalkAreaId;
  urgency: TalkUrgency;
  energyHint: TalkEnergyHint | null;
};

/**
 * What a sentence does to the day's energy, out of the box.
 *
 * Read it as the child's body, not as a mood label: "Ich bin leer" costs a lot,
 * "Ich bin froh" gives a little. Sentences that only address the parents
 * ("Mama und Papa!", the repair sentences) book nothing — and a family may
 * override every single value in the talker workbench.
 */
const ENERGY_HINTS: Partial<Record<TalkPhraseId, TalkEnergyHint>> = {
  // Plus: a good state carries the day a little further.
  "feeling.happy": { delta: 9, reasonKey: "talk.energyHint.good" },
  "feeling.excited": { delta: 9, reasonKey: "talk.energyHint.good" },
  // Minus, clearly: the child is running on empty or in pain.
  "feeling.empty": { delta: -18, reasonKey: "talk.energyHint.rest" },
  "body.tired": { delta: -18, reasonKey: "talk.energyHint.rest" },
  "body.break": { delta: -18, reasonKey: "talk.energyHint.rest" },
  "body.pain": { delta: -18, reasonKey: "talk.energyHint.body" },
  "body.tooLoud": { delta: -18, reasonKey: "talk.energyHint.reduce" },
  "wrong.afraid": { delta: -18, reasonKey: "talk.energyHint.reduce" },
  "wrong.help": { delta: -18, reasonKey: "talk.energyHint.reduce" },
  "wrong.leave": { delta: -18, reasonKey: "talk.energyHint.reduce" },
  // Minus, lightly: a need that is quickly met.
  "feeling.unsure": { delta: -9, reasonKey: "talk.energyHint.reduce" },
  "feeling.sad": { delta: -9, reasonKey: "talk.energyHint.reduce" },
  "feeling.angry": { delta: -9, reasonKey: "talk.energyHint.reduce" },
  "body.hungry": { delta: -9, reasonKey: "talk.energyHint.body" },
  "body.thirsty": { delta: -9, reasonKey: "talk.energyHint.body" },
  "body.toilet": { delta: -9, reasonKey: "talk.energyHint.body" },
  "body.tooBright": { delta: -9, reasonKey: "talk.energyHint.reduce" },
  "wrong.something": { delta: -9, reasonKey: "talk.energyHint.reduce" },
};

/**
 * A favourite theme carries the child: saying it out loud gives a little energy.
 * Food and people book nothing by default — eating is planned elsewhere.
 */
const TOPIC_HINT: TalkEnergyHint = { delta: 9, reasonKey: "talk.energyHint.good" };

/** The shipped default for one place — before any family override. */
export function defaultTalkEnergyPoints(phraseId: TalkPhraseId): number {
  if (String(phraseId).startsWith("talk.topic.")) return TOPIC_HINT.delta;
  return ENERGY_HINTS[phraseId]?.delta ?? 0;
}


const URGENT = new Set<TalkPhraseId>([
  "wrong.afraid",
  "wrong.help",
  "wrong.leave",
]);

/** Pure, deterministic metadata. It describes a parent suggestion, never an automatic action. */
export function talkSignalFor(phraseId: TalkPhraseId, area: TalkAreaId): TalkSignal {
  return {
    phraseId,
    area,
    urgency: URGENT.has(phraseId) ? "urgent" : phraseId === "wrong.something" ? "important" : "normal",
    energyHint:
      String(phraseId).startsWith("talk.topic.")
        ? TOPIC_HINT
        : (ENERGY_HINTS[phraseId] ?? null),
  };
}