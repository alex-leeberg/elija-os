/**
 * EditorCard — one question per card, Apple-Health-style.
 *
 * The activity editor answers three questions ("What is it? How does it feel?
 * Where does it fit?"), so every group gets its own glass card with an icon
 * chip, a short title and one explaining sentence. Nothing else.
 */
import type { ReactNode } from "react";

import { GlassPanel } from "@/components/ui/glass-panel";
import { IconChip, type IconChipProps } from "@/components/ui/icon-chip";
import { cn } from "@/lib/utils";

export function EditorCard({
  icon,
  title,
  hint,
  tone = "slate",
  colorBoard = false,
  bare = false,
  action,
  children,
  className,
  id,
}: {
  icon: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  tone?: IconChipProps["tone"];
  colorBoard?: boolean;
  /** Reuses the exact card surface while a parent context already names it. */
  bare?: boolean;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  /** Anchor for the header pills, which jump straight to their own card. */
  id?: string;
}) {
  return (
    <GlassPanel id={id} className={cn("p-4 scroll-mt-4", className)}>
      {!bare ? <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        <IconChip size="sm" tone={tone} tinted={colorBoard}>
          {icon}
        </IconChip>
        <div className="min-w-0">
          <h4 className="text-base font-semibold text-foreground">{title}</h4>
          {hint ? <p className="mt-0.5 text-sm text-slate-700">{hint}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div> : null}
      {children ? <div className={bare ? undefined : "mt-3"}>{children}</div> : null}
    </GlassPanel>
  );
}

/**
 * Horizontally scrollable chip lane — the mobile-first alternative to a select.
 * `wrap` turns the same lane into a full multi-row list ("show all"), so a
 * parent can see every option at once instead of swiping.
 */
export function ChipScroller({
  children,
  className,
  ariaLabel,
  wrap = false,
}: {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
  wrap?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "editor-chip-scroller -mx-1 flex gap-2 px-1 pb-1",
        wrap
          ? "flex-wrap"
          : "snap-x overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}
