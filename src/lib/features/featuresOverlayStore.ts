import { create } from "zustand";

/**
 * How the features article is presented:
 * - `overlay`     — full-screen surface with its own close X (founder letter, footers).
 * - `pricingDrawer` — tall mobile drawer ABOVE the pricing surface: closing it must
 *   land the visitor back on the price, and the demo call-to-action is dropped
 *   (they are already deciding about buying).
 */
export type FeaturesOverlayMode = "overlay" | "pricingDrawer";

type FeaturesOverlayState = {
  open: boolean;
  mode: FeaturesOverlayMode;
  openFeatures: (mode?: FeaturesOverlayMode) => void;
  closeFeatures: () => void;
};

export const useFeaturesOverlay = create<FeaturesOverlayState>((set) => ({
  open: false,
  mode: "overlay",
  openFeatures: (mode: FeaturesOverlayMode = "overlay") => set({ open: true, mode }),
  closeFeatures: () => set({ open: false }),
}));

export function openFeaturesOverlay(mode: FeaturesOverlayMode = "overlay"): void {
  useFeaturesOverlay.getState().openFeatures(mode);
}

export function closeFeaturesOverlay(): void {
  useFeaturesOverlay.getState().closeFeatures();
}
