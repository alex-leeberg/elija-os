/**
 * Markers on food rows: who answered, and through which door.
 *
 * The free talker ("Ich habe gegessen") and the card question ("Was hast du
 * gegessen?") must carry DIFFERENT markers. The database allows the talker
 * marker only once per day and food; sharing it made every second meal of the
 * same food fail silently in the kid view.
 */
export const TALK_FOOD_NOTE = "kid_talker";
export const AUTOLOG_CHILD_NOTE = "kid_autolog";
export const AUTOLOG_PARENT_NOTE = "live_autolog";

/** True when the child logged this row themselves (talker or card question). */
export function isChildFoodNote(note: string | null | undefined): boolean {
  return note === TALK_FOOD_NOTE || note === AUTOLOG_CHILD_NOTE;
}

/** Notes that fall under the talker's once-per-day rule. */
export function isTalkerOncePerDay(note: string | null | undefined): boolean {
  return note === TALK_FOOD_NOTE;
}
