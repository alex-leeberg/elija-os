/**
 * talkDrawerStyle.ts — the ONE look every talker surface shares.
 *
 * The talker that speaks for the child and the talker that asks a question
 * after an activity are the same board: same dark surface, same tile sizes,
 * same close and back buttons. These constants exist so that a change to the
 * talker can never leave a second, slightly different board behind.
 */

/** Overlay layer + content classes of the talker surface (no blur, solid). */
export const TALK_DRAWER_CONTENT =
  "max-h-[88dvh] border-elija-line bg-elija-void text-elija-foreground";

/**
 * Close and back buttons: a LIGHT circle with a dark glyph, so a child finds
 * the way out on a dark board without hunting for it. 56px, far above the 44px
 * floor, because these two are the most important buttons on the screen.
 */
export const TALK_NAV_BUTTON =
  "flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-elija-foreground text-elija-void hover:bg-elija-foreground/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70";
