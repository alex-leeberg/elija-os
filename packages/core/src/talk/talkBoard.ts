/**
 * talkBoard — the fixed layout of the child's speaking surface.
 *
 * The one rule that makes an AAC surface learnable: a place never moves.
 * Every area keeps its slot (1..8) forever, every phrase keeps its position
 * inside its area forever. The AI may produce pictures and clips — it may
 * never reorder anything here.
 *
 * Two levels only: areas → phrases. No folders, no depth, no search.
 */

export type TalkAreaId =
  | "feeling"
  | "body"
  | "food"
  | "wish"
  | "people"
  | "topic"
  | "wrong"
  | "repair";

/**
 * How an area behaves when tapped:
 *   - `phrases` — opens its own fixed phrase level,
 *   - `choice`  — hands over to the existing activity choice screen,
 *   - `dynamic` — the place is filled from the family's own lists (food, people,
 *                 topic); order is derived, never shuffled, and capped at eight,
 *   - `locked`  — the place exists (so it never moves later) but is not filled yet.
 */
export type TalkAreaKind = "phrases" | "choice" | "dynamic" | "locked";

/** Extra behaviour a phrase can carry besides speaking its own sentence. */
export type TalkPhraseAction = "repeatLast" | "louder";

export type TalkPhraseId =
  // 1 — Mir geht es …
  | "feeling.happy"
  | "feeling.excited"
  | "feeling.unsure"
  | "feeling.sad"
  | "feeling.angry"
  | "feeling.empty"
  // 2 — Mein Körper
  | "body.hungry"
  | "body.thirsty"
  | "body.toilet"
  | "body.pain"
  | "body.tooLoud"
  | "body.tooBright"
  | "body.tired"
  | "body.break"
  // 5 — Menschen: the one fixed sentence of a family-fed area. It is not shown
  // as a tile (the People area lists the family's own people); it belongs to
  // the always-visible parent button in the child's control rail.
  | "people.wantParent"
  // 7 — Etwas stimmt nicht
  | "wrong.something"
  | "wrong.afraid"
  | "wrong.help"
  | "wrong.leave"
  // 8 — Nochmal / anders
  | "repair.misunderstood"
  | "repair.other"
  | "repair.again"
  | "repair.louder";


export type TalkPhrase = {
  id: TalkPhraseId;
  area: TalkAreaId;
  /** Stable asset key. Curated pictures may replace its renderer, never its place. */
  symbolKey: string;
  /** Legacy fallback when neither a curated picture nor pictogram resolves. */
  glyph: string;
  action?: TalkPhraseAction;
};

export type TalkArea = {
  id: TalkAreaId;
  /** 1-based, immutable position on the first level. */
  slot: number;
  kind: TalkAreaKind;
  /** Stable asset key, independent from label, locale and theme. */
  symbolKey: string;
  glyph: string;
  phrases: readonly TalkPhrase[];
};

/** Never more than eight tiles on a level — same rule as the choice screen. */
export const TALK_MAX_TILES = 8;

function phrase(
  id: TalkPhraseId,
  area: TalkAreaId,
  symbolKey: string,
  glyph: string,
  action?: TalkPhraseAction,
): TalkPhrase {
  return action ? { id, area, symbolKey, glyph, action } : { id, area, symbolKey, glyph };
}

export const TALK_BOARD: readonly TalkArea[] = [
  {
    id: "feeling",
    slot: 1,
    kind: "phrases",
    symbolKey: "smile",
    glyph: "🙂",
    phrases: [
      phrase("feeling.happy", "feeling", "smile", "😊"),
      phrase("feeling.excited", "feeling", "party-popper", "🤩"),
      phrase("feeling.unsure", "feeling", "cloud", "😟"),
      phrase("feeling.sad", "feeling", "moon", "😢"),
      phrase("feeling.angry", "feeling", "activity", "😠"),
      phrase("feeling.empty", "feeling", "minus", "😶"),
    ],
  },
  {
    id: "body",
    slot: 2,
    kind: "phrases",
    symbolKey: "heart",
    glyph: "🫀",
    phrases: [
      phrase("body.hungry", "body", "utensils", "🍽️"),
      phrase("body.thirsty", "body", "milk", "🥤"),
      phrase("body.toilet", "body", "bath", "🚽"),
      phrase("body.pain", "body", "stethoscope", "🩹"),
      phrase("body.tooLoud", "body", "headphones", "🔊"),
      phrase("body.tooBright", "body", "sun", "💡"),
      phrase("body.tired", "body", "bed", "🥱"),
      phrase("body.break", "body", "timer", "⏸️"),
    ],
  },
  { id: "food", slot: 3, kind: "dynamic", symbolKey: "apple", glyph: "🍎", phrases: [] },
  { id: "wish", slot: 4, kind: "choice", symbolKey: "puzzle", glyph: "🧩", phrases: [] },
  {
    id: "people",
    slot: 5,
    kind: "dynamic",
    symbolKey: "users",
    glyph: "👨‍👩‍👧",
    // Not a tile: the People area shows the family's own people. This sentence
    // is reachable through the parent button that always sits in the rail.
    phrases: [phrase("people.wantParent", "people", "users", "👨‍👩‍👧")],
  },

  { id: "topic", slot: 6, kind: "dynamic", symbolKey: "star", glyph: "⭐", phrases: [] },
  {
    id: "wrong",
    slot: 7,
    kind: "phrases",
    symbolKey: "activity",
    glyph: "❗",
    phrases: [
      phrase("wrong.something", "wrong", "activity", "❗"),
      phrase("wrong.afraid", "wrong", "cloud", "😨"),
      phrase("wrong.help", "wrong", "hand", "🤝"),
      phrase("wrong.leave", "wrong", "home", "🚪"),
    ],
  },
  {
    id: "repair",
    slot: 8,
    kind: "phrases",
    symbolKey: "wrench",
    glyph: "🔁",
    phrases: [
      phrase("repair.misunderstood", "repair", "message-circle", "🤔"),
      phrase("repair.other", "repair", "list", "↔️"),
      phrase("repair.again", "repair", "refresh-cw", "🔁", "repeatLast"),
      phrase("repair.louder", "repair", "volume-2", "📣", "louder"),
    ],
  },
];

/** The board in its immutable order — never sorted or filtered for display. */
export function talkAreas(): readonly TalkArea[] {
  return TALK_BOARD;
}

export function talkArea(id: TalkAreaId): TalkArea | null {
  return TALK_BOARD.find((area) => area.id === id) ?? null;
}

export function talkAreaSlot(id: TalkAreaId): number {
  return talkArea(id)?.slot ?? 0;
}

export function talkPhrasesFor(id: TalkAreaId): readonly TalkPhrase[] {
  return talkArea(id)?.phrases ?? [];
}

export function talkPhrase(id: TalkPhraseId): TalkPhrase | null {
  for (const area of TALK_BOARD) {
    const found = area.phrases.find((p) => p.id === id);
    if (found) return found;
  }
  return null;
}

/** Every phrase of the board, in board order — used for clip pre-production. */
export function allTalkPhrases(): readonly TalkPhrase[] {
  return TALK_BOARD.flatMap((area) => area.phrases);
}

/** May this area be opened right now? Locked places stay visible but inert. */
export function isTalkAreaOpen(id: TalkAreaId): boolean {
  const area = talkArea(id);
  return Boolean(area && area.kind !== "locked");
}
