/**
 * How the bear appears in Kid View while he speaks (PO 2026-11-19, per device):
 * off = voice only (as before), picture = spotlight with his portrait,
 * animated = spotlight with the talking-bear video. Presentation only.
 */
export type BearPresenceMode = "off" | "picture" | "animated";
export const BEAR_PRESENCE_MODES: readonly BearPresenceMode[] = ["off", "picture", "animated"];
export const BEAR_PRESENCE_STORAGE_KEY = "elija.kid.bearPresence";
/** PO 2026-11-20: every family starts with the portrait; parents can switch to voice only or animated. */
export const DEFAULT_BEAR_PRESENCE: BearPresenceMode = "picture";

export function parseBearPresence(raw: string | null | undefined): BearPresenceMode {
  return BEAR_PRESENCE_MODES.includes(raw as BearPresenceMode) ? (raw as BearPresenceMode) : DEFAULT_BEAR_PRESENCE;
}

/** Spotlight only for a bear line that is actually playing — never for the child's own talker sentences, never in Pro. */
export function showBearSpotlight(mode: BearPresenceMode, line: string | null, opts: { adultMode: boolean }): boolean {
  return mode !== "off" && !opts.adultMode && !!line && line.trim().length > 0;
}
