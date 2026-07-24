import { useEffect, useState } from "react";
import { Drawer as DrawerPrimitive } from "vaul";

import { useChatDrawer } from "@/lib/chat/useChatDrawer";
import { ChatPane } from "./ChatPane";

/**
 * Tracks the visual viewport height so the drawer shrinks when the iOS
 * keyboard appears. `100dvh` does NOT shrink for the keyboard on iOS Safari,
 * which is why a fixed-height drawer leaves a big white gap above the keyboard.
 */
function useVisualViewportHeight(): string {
  const [h, setH] = useState<string>("100dvh");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setH(`${Math.round(vv.height)}px`);
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return h;
}

/**
 * Fullscreen, swipe-down-to-close drawer that hosts the Bear-Brother chat.
 * Mounted globally inside the admin shell.
 */
export function ChatDrawer() {
  const open = useChatDrawer((s) => s.open);
  const setOpen = useChatDrawer((s) => s.setOpen);
  const vvHeight = useVisualViewportHeight();

  return (
    <DrawerPrimitive.Root
      open={open}
      onOpenChange={setOpen}
      shouldScaleBackground={false}
      dismissible
      repositionInputs={false}
    >
      <DrawerPrimitive.Portal>
        <DrawerPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/40" />
        <DrawerPrimitive.Content
          aria-describedby={undefined}
          style={{ height: vvHeight, maxHeight: vvHeight }}
          className="fixed inset-x-0 bottom-0 z-[61] flex flex-col rounded-t-2xl border-t border-border bg-background outline-none"
        >
          <div className="mx-auto mt-2 mb-1 h-1.5 w-12 shrink-0 rounded-full bg-foreground/40 dark:bg-foreground/50" />
          <DrawerPrimitive.Title className="sr-only">Bear-Brother chat</DrawerPrimitive.Title>
          <div className="flex min-h-0 flex-1 flex-col">
            <ChatPane fillParent />
          </div>
        </DrawerPrimitive.Content>
      </DrawerPrimitive.Portal>
    </DrawerPrimitive.Root>
  );
}
