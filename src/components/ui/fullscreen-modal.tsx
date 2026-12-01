/**
 * Fullscreen modal shell (Radix Dialog).
 *
 * Bottom drawers fail for long, scroll-heavy surfaces on mobile: vertical
 * scrolling turns into an accidental drag-to-dismiss. This shell fills the
 * viewport (`h-dvh`), never drags, and exposes a single 44px close button.
 */
import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

export function FullscreenModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  headerSlot,
  footerSlot,
  contentClassName,
  headerClassName,
  bodyClassName,
  tone = "default",
  zClassName = "z-50",
  origin = null,
  titleClassName,
  descriptionClassName,
  closeClassName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Optional trailing controls in the top bar (left of the close button). */
  headerSlot?: ReactNode;
  /** Optional action bar pinned below the scroll area (save bars, wizards). */
  footerSlot?: ReactNode;
  contentClassName?: string;
  headerClassName?: string;
  bodyClassName?: string;
  /** Scoped visual shell. Agent keeps every other fullscreen surface unchanged. */
  tone?: "default" | "agent";
  /**
   * Stacking layer for overlay + content. Defaults to `z-50`; pass a higher
   * layer when the modal opens on top of an existing full-screen surface
   * (e.g. the Science Study Reader at `z-[120]`), otherwise the modal mounts
   * behind it while still trapping focus and pointer events.
   */
  zClassName?: string;
  /**
   * Viewport point the surface grows out of (the tapped tile's centre). When
   * set, the modal opens like the Talker overlay — from the tile to full
   * screen — instead of the quiet fade/zoom.
   */
  origin?: { x: number; y: number } | null;
  titleClassName?: string;
  descriptionClassName?: string;
  closeClassName?: string;
}) {
  const { t } = useTranslation(["common"]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={cn("fixed inset-0 bg-foreground/20 backdrop-blur-sm duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0", tone === "agent" && "agent-board-overlay", zClassName)} />
        <Dialog.Content
          style={origin ? { transformOrigin: `${origin.x}px ${origin.y}px` } : undefined}
          className={cn(
            "fixed inset-0 flex h-dvh w-screen flex-col overflow-hidden bg-background outline-none",
            origin
              ? "fullscreen-grow"
              : "duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
            tone === "agent" && "agent-board-modal ink-tokens",
            zClassName,
            contentClassName,
          )}
        >

          <div className={cn("glass-header sticky top-0 z-10 flex shrink-0 items-center gap-3 border-b border-border/60 px-4 py-2", tone === "agent" && "agent-board-modal-header", headerClassName)}>
            <div className="min-w-0 flex-1">
              <Dialog.Title className={cn("truncate text-lg font-semibold tracking-tight", titleClassName)}>
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className={cn("truncate text-sm text-muted-foreground", descriptionClassName)}>
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            {headerSlot}
            <Dialog.Close
              aria-label={t("common:close", { defaultValue: "Close" })}
              className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border glass-slate text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", tone === "agent" && "agent-board-close", closeClassName)}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", bodyClassName)}>
            {children}
          </div>
          {footerSlot ? (
            <div className="glass-header shrink-0 border-t border-border/60 px-4 py-3">
              {footerSlot}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
