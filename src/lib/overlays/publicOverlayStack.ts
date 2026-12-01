/**
 * publicOverlayStack — which public surfaces currently sit ON TOP of the demo.
 *
 * The founder's letter is a Vaul drawer. Anything opened from its footer
 * (features overlay, a legal page, the sign-in overlay) is portalled to
 * `document.body`, i.e. OUTSIDE the letter's drawer root — so Vaul treats taps
 * inside those surfaces as "outside" clicks and closes the letter underneath.
 * Closing the surface then dropped the visitor into the kid view instead of back
 * onto the letter.
 *
 * Every such surface registers itself here while it is open, and the letter
 * refuses to close as long as at least one is registered.
 */
import { useEffect } from "react";
import { create } from "zustand";

export type PublicOverlayKey = "features" | "tide" | "legal" | "login" | "gallery" | "science";

/** Pure set arithmetic, so the rule is testable without React. */
export function nextOpenKeys(
  current: readonly PublicOverlayKey[],
  key: PublicOverlayKey,
  open: boolean,
): PublicOverlayKey[] {
  const without = current.filter((entry) => entry !== key);
  return open ? [...without, key] : without;
}

type PublicOverlayState = {
  openKeys: PublicOverlayKey[];
  setOverlayOpen: (key: PublicOverlayKey, open: boolean) => void;
};

export const usePublicOverlayStack = create<PublicOverlayState>((set) => ({
  openKeys: [],
  setOverlayOpen: (key, open) =>
    set((state) => {
      const next = nextOpenKeys(state.openKeys, key, open);
      // Same membership: keep the old array so subscribers don't re-render.
      if (next.length === state.openKeys.length && next.every((k, i) => k === state.openKeys[i])) {
        return state;
      }
      return { openKeys: next };
    }),
}));

/** True while any public surface is stacked above the current one. */
export function usePublicOverlayOpen(): boolean {
  return usePublicOverlayStack((state) => state.openKeys.length > 0);
}

/** Registers a surface for as long as it is open (and on unmount). */
export function useRegisterPublicOverlay(key: PublicOverlayKey, open: boolean): void {
  const setOverlayOpen = usePublicOverlayStack((state) => state.setOverlayOpen);
  useEffect(() => {
    setOverlayOpen(key, open);
    if (!open) return;
    return () => setOverlayOpen(key, false);
  }, [key, open, setOverlayOpen]);
}
