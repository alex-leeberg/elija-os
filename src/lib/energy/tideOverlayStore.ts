import { create } from "zustand";

/** Chapters the overlay can open at (matches `data-tide-section` in the article). */
export type TideOverlaySection = "sequence";

type TideOverlayState = {
  open: boolean;
  section: TideOverlaySection | null;
  setOpen: (open: boolean, section?: TideOverlaySection | null) => void;
};

export const useTideOverlay = create<TideOverlayState>((set) => ({
  open: false,
  section: null,
  setOpen: (open, section = null) => set({ open, section: open ? section : null }),
}));

/**
 * Also used directly as an onClick handler, so anything that is not a known
 * chapter (e.g. the click event) simply opens the article at the top.
 */
export function openTideOverlay(section?: TideOverlaySection | null | object): void {
  useTideOverlay.getState().setOpen(true, section === "sequence" ? section : null);
}

export function closeTideOverlay(): void {
  useTideOverlay.getState().setOpen(false);
}
