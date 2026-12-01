/**
 * A plain primary click stays in the current app surface and opens its overlay.
 * Every browser-native alternate navigation (modifier or non-primary button)
 * must keep the anchor's real URL for new tabs, copy-link and context menus.
 */
export type LinkActivation = {
  button: number;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  defaultPrevented: boolean;
};

export function shouldOpenOverlay(event: LinkActivation): boolean {
  return (
    event.button === 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.defaultPrevented
  );
}