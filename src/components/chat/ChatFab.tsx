import { useChatDrawer } from "@/lib/chat/useChatDrawer";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { BearBrandMark } from "@/components/branding/BearBrandMark";
import { Button } from "@/components/ui/button";

/**
 * Global Floating Action Button for the Bear chat.
 * Anchored bottom-right, respects iOS safe area, shows an unread dot.
 */
export function ChatFab() {
  const { t } = useTranslation(["common"]);
  const open = useChatDrawer((s) => s.open);
  const unread = useChatDrawer((s) => s.unread);
  const openDrawer = useChatDrawer((s) => s.openDrawer);

  if (open) return null;

  return (
    <Button
      type="button"
      size="icon"
      onClick={openDrawer}
      aria-label={t("common:chat.open")}
      className={cn(
        "chat-fab-agent-trace fixed z-50 isolate h-14 w-14 overflow-visible rounded-full p-0",
        "bg-background text-foreground shadow-lg backdrop-blur",
        "transition-transform hover:scale-105 active:scale-95",
      )}
      style={{
        right: "calc(1rem + env(safe-area-inset-right))",
        bottom: "calc(1rem + env(safe-area-inset-bottom))",
      }}
    >
      <BearBrandMark size={56} shape="circle" className="h-[50px] w-[50px]" />
      {unread && (
        <span
          aria-hidden
          className="absolute right-1 top-1 h-3 w-3 animate-pulse rounded-full border-2 border-background bg-amber-400"
        />
      )}
    </Button>
  );
}
