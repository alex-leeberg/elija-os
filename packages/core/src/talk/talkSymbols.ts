/**
 * talkSymbols — which picture belongs to which place on the speaking surface.
 *
 * A place on the board never moves, so a curated picture is bound to the
 * PLACE (area or phrase), not to a Lucide symbol name. Two phrases may share
 * a pictogram fallback ("cloud"), yet each still gets its own picture.
 *
 * Resolution order, always the same:
 *   1. the family's own picture (an override the parents made),
 *   2. the global founder standard (`family_id IS NULL`),
 *   3. the pictogram / glyph baked into the board.
 */
import { TALK_BOARD, type TalkAreaId, type TalkPhraseId } from "./talkBoard";
import { isTalkPauseActionKey } from "./talkPauseActions";

export type TalkSymbolScope = "family" | "global";

/** One curatable place on the board. `key` is stable forever. */
export type TalkSlot = {
  key: string;
  kind: "area" | "phrase";
  areaId: TalkAreaId;
  phraseId: TalkPhraseId | null;
  /** Pictogram fallback. */
  symbolKey: string;
  glyph: string;
};

export type TalkSymbolRow = {
  symbolKey: string;
  familyId: string | null;
  /** Theme this picture belongs to; `null` = valid for every theme. */
  setId?: string | null;
  storagePath: string;
  altText: string;
  signedUrl?: string | null;
};

export type ResolvedTalkSymbol = {
  key: string;
  scope: TalkSymbolScope;
  /** Theme of the winning picture; `null` = "valid for every theme". */
  setId: string | null;
  /** True when the picture was made for the theme the child sees right now. */
  matchedActiveSet: boolean;
  storagePath: string;
  altText: string;
  signedUrl: string | null;
};


/** The board's key for an area place. */
export function talkAreaSlotKey(areaId: TalkAreaId): string {
  return `area.${areaId}`;
}

/** Every curatable place, in board order — areas first, then their phrases. */
export function talkSlots(): TalkSlot[] {
  const slots: TalkSlot[] = [];
  for (const area of TALK_BOARD) {
    slots.push({
      key: talkAreaSlotKey(area.id),
      kind: "area",
      areaId: area.id,
      phraseId: null,
      symbolKey: area.symbolKey,
      glyph: area.glyph,
    });
    for (const phrase of area.phrases) {
      slots.push({
        key: phrase.id,
        kind: "phrase",
        areaId: area.id,
        phraseId: phrase.id,
        symbolKey: phrase.symbolKey,
        glyph: phrase.glyph,
      });
    }
  }
  return slots;
}

/**
 * Places whose tiles come from the family's own lists (food, people, topic).
 * They are keyed `talk.<area>.<stable-key>` so a curated picture survives a
 * rename of the label.
 */
const DYNAMIC_SLOT = /^talk\.(food|people|topic|autolog|medicine)\.[a-z0-9][a-z0-9._-]{0,60}$/;

/**
 * The day's own questions are talker places too, so a picture for "Was hast du
 * gegessen?" is curated in exactly the same place as every other tile:
 *   - `talk.autolog.<kind>`   the question itself (also the Brain+ tile),
 *   - `talk.medicine.<slug>`  one medicine from the family's own vocabulary.
 * Food answers keep their existing `talk.food.<tag>` places — untouched.
 */
export function talkAutoLogSlotKey(kind: string): string {
  return `talk.autolog.${kind}`;
}

export function talkMedicineSlotKey(slug: string): string {
  return `talk.medicine.${slug}`;
}

/** Grouping id the parents' workbench uses for the question places. */
export const TALK_AUTOLOG_AREA = "autolog";
/** Grouping id for the family's medicine list. */
export const TALK_MEDICINE_AREA = "medicine";

/** A talker sentence a family (or the founder) added themselves. */
/** `talk.wish.<conceptId>` / `talk.wish.tag.<slug>` — "Ich möchte …" activities and their categories. */
const WISH_SLOT = /^talk\.wish\.(tag\.)?[a-z0-9][a-z0-9._-]{0,80}$/;
/** `focus.<id>` — Focus Mode sentences (core `kid/focusMode.ts`). */
const FOCUS_SLOT = /^focus\.[a-zA-Z][a-zA-Z0-9]{1,39}(\.[a-zA-Z][a-zA-Z0-9]{1,39})?$/;
const CUSTOM_SLOT = /^talk\.custom\.[a-z0-9][a-z0-9-]{0,60}$/;

/** Is this a place the board owns? Guards the server against free keys. */
export function isTalkSlotKey(key: string): boolean {
  return (
    talkSlots().some((slot) => slot.key === key)
    || DYNAMIC_SLOT.test(key)
    || CUSTOM_SLOT.test(key)
    || WISH_SLOT.test(key)
    || FOCUS_SLOT.test(key)
    || isTalkPauseActionKey(key)
  );
}

/** `talk.custom.<key>` — stable place key of an own talker sentence. */
export function talkCustomSlotKey(phraseKey: string): string {
  return `talk.custom.${phraseKey}`;
}

export function isTalkCustomSlotKey(key: string): boolean {
  return CUSTOM_SLOT.test(key);
}


/** How the child's board picks between several pictures for one place. */
export type TalkSymbolResolveOptions = {
  /** The theme the child sees right now (`families.active_symbol_set_id`). */
  activeSetId?: string | null;
  /** Order for the last resort "some other theme has a picture" — official first. */
  setPriority?: readonly string[];
  /** A Talker-only override makes the selected world's shared standard beat
   * universal pictures. Family pictures made for that world still win. */
  preferActiveThemeAcrossScopes?: boolean;
};

/**
 * One winner per place, always the same order:
 *   family + active theme → family + "every theme" → standard + active theme →
 *   standard + "every theme" → any other theme (family before standard,
 *   `setPriority` order) → pictogram (no row at all).
 *
 * A lower rank wins. Unknown places and other families' rows are dropped, so a
 * stale row can never invent a place or leak a picture.
 */
function rankOf(
  scope: TalkSymbolScope,
  setId: string | null,
  options: TalkSymbolResolveOptions,
): number {
  const scopeRank = scope === "family" ? 0 : 1;
  if (options.preferActiveThemeAcrossScopes && options.activeSetId) {
    if (setId === options.activeSetId) return scopeRank;
    if (setId === null) return 10 + scopeRank;
  }
  if (options.activeSetId && setId === options.activeSetId) return scopeRank * 10;
  if (setId === null) return scopeRank * 10 + 1;
  const index = options.setPriority?.indexOf(setId) ?? -1;
  const themeRank = index >= 0 ? index : (options.setPriority?.length ?? 0);
  return 100 + themeRank * 2 + scopeRank;

}

/** The Talker defaults to Klar until a family deliberately follows the app
 * theme (`null`) or chooses another Talker-only world. */
export function effectiveTalkThemeSetId(
  storedTalkThemeSetId: string | null | undefined,
  generalThemeSetId: string | null | undefined,
  clearThemeSetId: string | null | undefined,
): { setId: string | null; followsGeneralTheme: boolean } {
  if (storedTalkThemeSetId === null) {
    return { setId: generalThemeSetId ?? clearThemeSetId ?? null, followsGeneralTheme: true };
  }
  return {
    setId: storedTalkThemeSetId ?? clearThemeSetId ?? generalThemeSetId ?? null,
    followsGeneralTheme: false,
  };
}

export function resolveTalkSymbols(
  rows: readonly TalkSymbolRow[],
  familyId: string | null,
  options: TalkSymbolResolveOptions = {},
): Map<string, ResolvedTalkSymbol> {
  const resolved = new Map<string, ResolvedTalkSymbol>();
  const ranks = new Map<string, number>();
  for (const row of rows) {
    if (!isTalkSlotKey(row.symbolKey)) continue;
    const isFamily = row.familyId !== null && row.familyId === familyId;
    if (row.familyId !== null && !isFamily) continue;
    const scope: TalkSymbolScope = isFamily ? "family" : "global";
    const setId = row.setId ?? null;
    const rank = rankOf(scope, setId, options);
    const currentRank = ranks.get(row.symbolKey);
    if (currentRank !== undefined && currentRank <= rank) continue;
    ranks.set(row.symbolKey, rank);
    resolved.set(row.symbolKey, {
      key: row.symbolKey,
      scope,
      setId,
      matchedActiveSet: Boolean(options.activeSetId) && setId === options.activeSetId,
      storagePath: row.storagePath,
      altText: row.altText,
      signedUrl: row.signedUrl ?? null,
    });
  }
  return resolved;
}

