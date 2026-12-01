/**
 * talkInterpreter — the bear as interpreter, for the PARENTS only.
 *
 * The child's surface stays closed and never predicts. What the bear may do is
 * tell the adults what it noticed: "she said 'too loud' four times this week,
 * three of them in the afternoon". Nothing here is generated text — every
 * suggestion is a counted pattern with its evidence attached, so a parent can
 * always see why it appeared, and the whole thing can be switched off.
 *
 * Deterministic on purpose: same events in, same suggestions out.
 */
import { berlinHHMM } from "../time/berlinNow";

import type { TalkAreaId, TalkPhraseId } from "./talkBoard";
import type { TalkUrgency } from "./talkSignals";

export type TalkEvent = {
  phraseId: TalkPhraseId | string;
  area?: TalkAreaId | string | null;
  urgency?: TalkUrgency | null;
  /** ISO timestamp of the tap. */
  at: string;
};

export type TalkSuggestionKey =
  | "sensoryLoad"
  | "needsBreak"
  | "askedForHelp"
  | "notUnderstood"
  | "hungryEarlier";

export type TalkSuggestion = {
  key: TalkSuggestionKey;
  /** How often the pattern occurred inside the window. */
  count: number;
  windowDays: number;
  /** Most frequent hour of day (family-local, 0..23) or null when spread out. */
  peakHour: number | null;
  /** Exactly the phrases this suggestion is built from — the "why". */
  evidence: string[];
};

export const TALK_INTERPRETER_WINDOW_DAYS = 14;
export const TALK_INTERPRETER_MAX_SUGGESTIONS = 3;

const RULES: ReadonlyArray<{
  key: TalkSuggestionKey;
  phrases: readonly string[];
  minCount: number;
}> = [
  { key: "sensoryLoad", phrases: ["body.tooLoud", "body.tooBright"], minCount: 3 },
  { key: "needsBreak", phrases: ["body.break", "body.tired"], minCount: 3 },
  { key: "askedForHelp", phrases: ["wrong.help", "wrong.leave", "wrong.afraid"], minCount: 2 },
  { key: "notUnderstood", phrases: ["repair.misunderstood", "repair.again"], minCount: 3 },
  { key: "hungryEarlier", phrases: ["body.hungry"], minCount: 4 },
];

/** Hour of day in the family's own timezone — never the server's. */
function hourOf(iso: string): number | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const hour = Number(berlinHHMM(date).slice(0, 2));
  return Number.isFinite(hour) ? hour : null;
}

function peakHourOf(hours: readonly number[]): number | null {
  if (hours.length < 3) return null;
  const tally = new Map<number, number>();
  for (const hour of hours) tally.set(hour, (tally.get(hour) ?? 0) + 1);
  let best: { hour: number; count: number } | null = null;
  for (const [hour, count] of [...tally.entries()].sort((a, b) => a[0] - b[0])) {
    if (!best || count > best.count) best = { hour, count };
  }
  // Only call it a peak when it is more than a coincidence.
  return best && best.count >= Math.max(2, Math.ceil(hours.length / 2)) ? best.hour : null;
}

/**
 * @param events talker taps, any order
 * @param now    reference instant; events older than the window are ignored
 */
export function buildTalkSuggestions(
  events: readonly TalkEvent[],
  now: Date = new Date(),
  windowDays: number = TALK_INTERPRETER_WINDOW_DAYS,
): TalkSuggestion[] {
  const cutoff = now.getTime() - windowDays * 24 * 60 * 60 * 1000;
  const inWindow = events.filter((event) => {
    const time = new Date(event.at).getTime();
    return Number.isFinite(time) && time >= cutoff && time <= now.getTime();
  });

  const suggestions: TalkSuggestion[] = [];
  for (const rule of RULES) {
    const matching = inWindow.filter((event) => rule.phrases.includes(String(event.phraseId)));
    if (matching.length < rule.minCount) continue;
    const hours = matching
      .map((event) => hourOf(event.at))
      .filter((hour): hour is number => hour !== null);
    suggestions.push({
      key: rule.key,
      count: matching.length,
      windowDays,
      peakHour: peakHourOf(hours),
      evidence: [...new Set(matching.map((event) => String(event.phraseId)))].sort(),
    });
  }

  return suggestions
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, TALK_INTERPRETER_MAX_SUGGESTIONS);
}

/** Family switch: the interpreter is on unless a family turned it off. */
export function isInterpreterEnabled(flags: Record<string, unknown> | null | undefined): boolean {
  const value = flags?.["talker_interpreter"];
  return value !== false;
}
