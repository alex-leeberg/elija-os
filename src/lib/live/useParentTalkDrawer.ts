import { create } from "zustand";

/** Centre of the button the overlay grows out of (viewport px), if known. */
export type TalkOrigin = { x: number; y: number } | null;

export const useParentTalkDrawer = create<{
  open: boolean;
  origin: TalkOrigin;
  setOpen: (open: boolean, from?: Element | null) => void;
}>((set) => ({
  open: false,
  origin: null,
  setOpen: (open, from) => {
    if (open && from) {
      const r = from.getBoundingClientRect();
      set({ open, origin: { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
    } else set({ open });
  },
}));

/** Live pill tapped again while on Live: same jump as the "Zu Jetzt" chip. */
export const JUMP_TO_NOW_EVENT = "elija:jump-to-now";
export function requestJumpToNow() {
  window.dispatchEvent(new Event(JUMP_TO_NOW_EVENT));
}
