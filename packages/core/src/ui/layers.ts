/**
 * One place for the stacking order of nested drawers.
 *
 * Nested drawers only stay usable when every new layer knows what already
 * sits above it. These four levels are the whole ladder for the symbols
 * workbench; scattered z-values were how a picture workshop once ended up
 * behind the drawer that opened it.
 *
 * Rule: activity editor < micro-step editor < picture workshop < privacy
 * declaration. Each level reserves TWO numbers (overlay, then content) so an
 * overlay never covers the content it belongs to.
 */
export const DRAWER_LAYERS = {
  /** Activity editor — the base drawer (Vaul default). */
  activityEditor: { overlay: 49, content: 50, overlayClass: "z-[49]", contentClass: "z-[50]" },
  /**
   * Activity editor opened from Kid View Pro: above the full-screen Kid View
   * (`z-[100]`) yet below micro-step editor and picture workshop.
   */
  kidActivityEditor: { overlay: 115, content: 116, overlayClass: "z-[115]", contentClass: "z-[116]" },
  /**
   * Full-screen Pro search: above Kid View (`z-[100]`) and the Pro frame
   * (`z-[110]`/`z-[111]`), below the activity editor it can open.
   */
  kidSearch: { overlay: 112, content: 113, overlayClass: "z-[112]", contentClass: "z-[113]" },
  /**
   * Guided "new activity" full screen: above Kid View and the Pro frame, below
   * the micro-step editor, picture workshop and upload declaration it opens.
   */
  guidedCreate: { overlay: 117, content: 118, overlayClass: "z-[117]", contentClass: "z-[118]" },
  /** Micro-step detail — opens on top of the activity editor. */
  stepEditor: { overlay: 121, content: 122, overlayClass: "z-[121]", contentClass: "z-[122]" },
  /** Picture workshop (generate / replace) — second door from either editor. */
  imageWorkshop: { overlay: 135, content: 136, overlayClass: "z-[135]", contentClass: "z-[136]" },
  /** Photo-or-AI declaration before an upload — must sit above everything. */
  uploadDeclaration: { overlay: 137, content: 138, overlayClass: "z-[137]", contentClass: "z-[138]" },
  /**
   * Voice-message history — opens from inside the full-screen Sprechen
   * overlay (`z-[70]`), so it must sit above it or it opens invisibly behind.
   */
  talkHistory: { overlay: 80, content: 81, overlayClass: "z-[80]", contentClass: "z-[81]" },
  /**
   * The day's question ("Was hast du gegessen?"). It must sit above the
   * full-screen Kid View (`z-[100]`) and above the kid theme drawer (`z-[200]`),
   * otherwise the child is asked behind its own screen — which is exactly how
   * the question once went missing entirely.
   */
  autoLogAsk: { overlay: 210, content: 211, overlayClass: "z-[210]", contentClass: "z-[211]" },
  /** Talker studio stands above night/Pro, below the shared text editor. */
  talkStudio: { overlay: 275, content: 276, overlayClass: "z-[275]", contentClass: "z-[276]" },
  talkStudioPicker: { overlay: 285, content: 286, overlayClass: "z-[285]", contentClass: "z-[286]" },
  /**
   * Fullscreen text editor (notes, free text). Opens from ANY drawer —
   * including the day's question — so it must sit above all of them, or the
   * drawer's dimmer covers the text being typed.
   */
  focusEditor: { overlay: 300, content: 301, overlayClass: "z-[300]", contentClass: "z-[301]" },
} as const;

export type DrawerLayerName = keyof typeof DRAWER_LAYERS;

/** Tailwind arbitrary-value class for a layer, e.g. `z-[136]`. */
export function layerClass(
  name: DrawerLayerName,
  part: "overlay" | "content",
): string {
  return part === "overlay"
    ? DRAWER_LAYERS[name].overlayClass
    : DRAWER_LAYERS[name].contentClass;
}
