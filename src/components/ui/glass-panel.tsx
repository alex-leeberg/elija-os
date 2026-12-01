/**
 * GlassPanel — the default panel surface for ordinary chrome.
 *
 * Replaces flat `bg-card border border-border` boxes with the glass tokens
 * defined in `src/styles.css`. `slate` is the neutral default; `slateStrong`
 * is for panels stacked on other glass (nested drawers). The coloured tones
 * stay reserved for the pricing pillars, and `amber` for the founder voice.
 *
 * Layout-neutral by design: it only paints a surface, so dropping it around
 * existing content cannot break a grid. See `docs/DESIGN_SYSTEM.md` § 5.
 */
import type { ElementType, HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

const TONE = {
  slate: "glass-slate",
  slateStrong: "glass-slate-strong",
  /** Dark counterpart of `slate` — required on the deep-blue Live surface,
   *  where the light glass would swallow the theme's light text tokens. */
  ink: "glass-ink",
  amber: "founder-glass",
  brown: "glass-brown",
  /** Opaque warm surface — required on the deep-blue onboarding background,
   *  where the translucent `brown` tint shows the blue through. */
  brownSolid: "glass-brown-solid",

  green: "glass-green",
  blue: "glass-blue",
} as const;

export type GlassPanelTone = keyof typeof TONE;

export type GlassPanelProps = HTMLAttributes<HTMLDivElement> & {
  as?: ElementType;
  tone?: GlassPanelTone;
  /** Adds the hover lift for tappable cards. */
  interactive?: boolean;
};

export function GlassPanel({
  as: Tag = "div",
  tone = "slate",
  interactive = false,
  className,
  children,
  ...props
}: GlassPanelProps) {
  return (
    <Tag
      className={cn(
        "relative rounded-3xl text-card-foreground",
        TONE[tone],
        interactive && "transition-shadow hover:shadow-md",
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}
