import { Drawer as DrawerPrimitive } from "vaul";

import { useVisualViewportBox } from "@/hooks/useVisualViewportBox";
import { useChatDrawer } from "@/lib/chat/useChatDrawer";
import { ChatPane } from "./ChatPane";

/**
 * Fullscreen, swipe-down-to-close drawer that hosts the Bear chat.
 * Mounted globally inside the admin shell.
 *
 * Geometry is anchored to the *visual* viewport (top + height) rather than
 * `bottom: 0`: a bottom-anchored fixed element resolves against the layout
 * viewport, which never shrinks for the on-screen keyboard, so the composer
 * would end up behind it. See `focusViewport.ts`.
 */
export function ChatDrawer() {
  const open = useChatDrawer((s) => s.open);
  const setOpen = useChatDrawer((s) => s.setOpen);
  const box = useVisualViewportBox(open);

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
          style={{ top: box.top, left: box.left, height: box.height }}
          className="fixed right-0 z-[61] flex w-full flex-col rounded-t-2xl border-t border-border bg-background outline-none"
        >
          <div className="mx-auto mt-2 mb-1 h-1.5 w-12 shrink-0 rounded-full bg-foreground/40" />
          <DrawerPrimitive.Title className="sr-only">Bear chat</DrawerPrimitive.Title>
          <div className="flex min-h-0 flex-1 flex-col">
            <ChatPane fillParent />
          </div>
        </DrawerPrimitive.Content>
      </DrawerPrimitive.Portal>
    </DrawerPrimitive.Root>
  );
}
