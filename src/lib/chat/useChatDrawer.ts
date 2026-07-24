import { create } from "zustand";

type ChatDrawerState = {
  open: boolean;
  unread: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  setOpen: (open: boolean) => void;
  setUnread: (unread: boolean) => void;
};

export const useChatDrawer = create<ChatDrawerState>((set) => ({
  open: false,
  unread: false,
  openDrawer: () => set({ open: true, unread: false }),
  closeDrawer: () => set({ open: false }),
  setOpen: (open) => set((s) => ({ open, unread: open ? false : s.unread })),
  setUnread: (unread) => set({ unread }),
}));
