/**
 * SurfaceCard.tsx — the one card surface for the whole Symbols section.
 *
 * Replaces the old `border border-border` boxes: no hard border, a hairline
 * ring, a soft shadow and a large radius. Everything in Konzepte, Routinen and
 * Symbolsätze sits on this so the three tabs read as one product.
 */

import type { ElementType, HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/**
 * `slate` is the default premium glass surface from `docs/DESIGN_SYSTEM.md`.
 * `slateStrong` is for cards stacked on other glass (nested drawers); `paper`
 * remains only as the historical flat fallback. Tones are surface-only, so
 * switching one can never move a layout.
 */
const TONE = {
  slate: "glass-slate",
  slateStrong: "glass-slate-strong",
  paper: "bg-card shadow-sm ring-1 ring-black/[0.04]",
} as const;

export function SurfaceCard({
  as: Tag = "div",
  interactive = false,
  tone = "slate",
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  as?: ElementType;
  interactive?: boolean;
  tone?: keyof typeof TONE;
}) {
  return (
    <Tag
      className={cn(
        "rounded-3xl p-5 text-card-foreground",
        TONE[tone],
        interactive && "transition-shadow hover:shadow-md",
        className,
      )}
      {...props}
    />
  );
}
