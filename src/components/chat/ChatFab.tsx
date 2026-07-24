import { useChatDrawer } from "@/lib/chat/useChatDrawer";
import { cn } from "@/lib/utils";

/**
 * Global Floating Action Button for the Bear-Brother chat.
 * Anchored bottom-right, respects iOS safe area, shows an unread dot.
 */
export function ChatFab() {
  const open = useChatDrawer((s) => s.open);
  const unread = useChatDrawer((s) => s.unread);
  const openDrawer = useChatDrawer((s) => s.openDrawer);

  if (open) return null;

  return (
    <button
      type="button"
      onClick={openDrawer}
      aria-label="Open Bear-Brother chat"
      className={cn(
        "fixed z-50 flex h-14 w-14 items-center justify-center rounded-full",
        "bg-gradient-to-br from-primary to-primary/70 text-primary-foreground",
        "shadow-lg shadow-primary/30 ring-1 ring-primary/30 backdrop-blur",
        "transition-transform hover:scale-105 active:scale-95",
      )}
      style={{
        right: "calc(1rem + env(safe-area-inset-right))",
        bottom: "calc(1rem + env(safe-area-inset-bottom))",
      }}
    >
      <span className="text-2xl leading-none" aria-hidden>
        🐻
      </span>
      {unread && (
        <span
          aria-hidden
          className="absolute right-1 top-1 h-3 w-3 animate-pulse rounded-full border-2 border-background bg-amber-400"
        />
      )}
    </button>
  );
}
