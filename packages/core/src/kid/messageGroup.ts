/**
 * messageGroup — how a burst of sentences stays readable inside the day plan.
 *
 * The live plan is a mixture of plan and conversation. A child that goes wild
 * on the talker must never push the day out of reach, and no sentence may be
 * lost either. Same principle as the tag rail in the activity editor: a few
 * entries stand open, many entries become one horizontally scrollable row that
 * can be expanded on demand.
 *
 * Pure on purpose — the rule is tested, not eyeballed.
 */

/** Sentences that stand open under a card before the group collapses. */
export const KID_MESSAGE_OPEN_LIMIT = 3;

export type KidMessageGroupLayout = "stack" | "rail";

export type KidMessageGroup<M> = {
  layout: KidMessageGroupLayout;
  /** Every message of the group, oldest first — the rail scrolls, nothing is dropped. */
  messages: M[];
  /** How many sentences sit beyond the two that fit openly. */
  extraCount: number;
  /** True when a toggle should be offered at all. */
  collapsible: boolean;
};

export function groupKidMessages<M>(
  messages: readonly M[],
  options: { expanded?: boolean } = {},
): KidMessageGroup<M> {
  const list = [...messages];
  const collapsible = list.length > KID_MESSAGE_OPEN_LIMIT;
  return {
    layout: collapsible && !options.expanded ? "rail" : "stack",
    messages: list,
    extraCount: Math.max(0, list.length - KID_MESSAGE_OPEN_LIMIT),
    collapsible,
  };
}

/** Short form for the compact rail: one glance, never a wall of text. */
export function shortenSentence(sentence: string, max = 42): string {
  const clean = sentence.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

/** Food/drink repeats stack only when tapped within this window (else separate meals). */
export const FOOD_STACK_WINDOW_MS = 3 * 60_000;

export type StackableMessage = {
  sender: string;
  sentence: string;
  createdAt: string;
  area?: string | null;
  phraseId?: string | null;
};

export type MessageStack<M> = {
  /** The repeating unit (1 sentence or a child+bear pair), newest occurrence. */
  unit: M[];
  /** How often the unit occurred back to back (1 = no stack). */
  count: number;
  /** Every message of the run, oldest first — nothing is dropped. */
  all: M[];
};

const isFood = (m: StackableMessage) =>
  m.area === "food" || m.area === "drink" || Boolean(m.phraseId?.startsWith("talk.food."));
const sameMsg = (a: StackableMessage, b: StackableMessage) =>
  a.sender === b.sender && a.sentence.trim() === b.sentence.trim();
const ms = (m: StackableMessage) => new Date(m.createdAt).getTime() || 0;

/**
 * Collapses back-to-back repeats: the same sentence (period 1) or the same
 * call-and-response pair (period 2). Food/drink repeats only stack inside
 * FOOD_STACK_WINDOW_MS — later taps are a new meal and must stay checkable.
 */
export function stackRepeatedMessages<M extends StackableMessage>(messages: readonly M[]): MessageStack<M>[] {
  const out: MessageStack<M>[] = [];
  let i = 0;
  const closeEnough = (prev: M, next: M) =>
    !(isFood(prev) || isFood(next)) || ms(next) - ms(prev) <= FOOD_STACK_WINDOW_MS;
  while (i < messages.length) {
    let best = { period: 1, count: 1 };
    for (const period of [1, 2]) {
      if (i + period > messages.length) continue;
      if (period === 2 && sameMsg(messages[i]!, messages[i + 1]!)) continue;
      let count = 1;
      while (true) {
        const s = i + count * period;
        if (s + period > messages.length) break;
        let ok = true;
        for (let k = 0; k < period; k++) {
          if (!sameMsg(messages[i + k]!, messages[s + k]!) || !closeEnough(messages[s - period + k]!, messages[s + k]!)) ok = false;
        }
        if (!ok) break;
        count++;
      }
      if (count > 1 && count * period > best.count * best.period) best = { period, count };
    }
    const len = best.period * best.count;
    const all = messages.slice(i, i + len);
    out.push({ unit: all.slice(len - best.period), count: best.count, all });
    i += len;
  }
  return out;
}
