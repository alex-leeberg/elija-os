/**
 * IconChip — the ONE way to render an icon on top of coloured glass.
 *
 * Bare glyphs lose contrast on tinted surfaces, so every icon sits in a
 * translucent white chip (`glass-chip`) with a squircle radius and a 44px
 * floor for anything interactive. See `docs/DESIGN_SYSTEM.md` § 6.
 */
import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

type ChipSize = "sm" | "md" | "lg";

/** `sm` is decorative-only (below the 44px tap floor). */
const SIZE: Record<ChipSize, string> = {
  sm: "h-9 w-9 rounded-xl [&_svg]:h-4 [&_svg]:w-4",
  md: "h-11 w-11 rounded-2xl [&_svg]:h-5 [&_svg]:w-5",
  lg: "h-14 w-14 rounded-2xl [&_svg]:h-6 [&_svg]:w-6",
};

/** Glyph tint. Neutral by default so the chip works on any glass. */
const TONE = {
  slate: "text-slate-700 [--icon-chip-tone:var(--editor-chip-slate)] [--icon-chip-ring:var(--editor-chip-slate-ring)]",
  amber: "text-amber-700 [--icon-chip-tone:var(--editor-chip-amber)] [--icon-chip-ring:var(--editor-chip-amber-ring)]",
  brown: "text-[oklch(0.42_0.06_60)] [--icon-chip-tone:var(--editor-chip-brown)] [--icon-chip-ring:var(--editor-chip-brown-ring)]",
  green: "text-[oklch(0.4_0.1_155)] [--icon-chip-tone:var(--editor-chip-green)] [--icon-chip-ring:var(--editor-chip-green-ring)]",
  blue: "text-[oklch(0.45_0.13_240)] [--icon-chip-tone:var(--editor-chip-blue)] [--icon-chip-ring:var(--editor-chip-blue-ring)]",
  sky: "text-[oklch(0.42_0.12_230)] [--icon-chip-tone:var(--editor-chip-sky)] [--icon-chip-ring:var(--editor-chip-sky-ring)]",
  teal: "text-[oklch(0.39_0.09_185)] [--icon-chip-tone:var(--editor-chip-teal)] [--icon-chip-ring:var(--editor-chip-teal-ring)]",
  cyan: "text-[oklch(0.4_0.1_205)] [--icon-chip-tone:var(--editor-chip-cyan)] [--icon-chip-ring:var(--editor-chip-cyan-ring)]",
  violet: "text-[oklch(0.45_0.14_295)] [--icon-chip-tone:var(--editor-chip-violet)] [--icon-chip-ring:var(--editor-chip-violet-ring)]",
  rose: "text-[oklch(0.47_0.14_8)] [--icon-chip-tone:var(--editor-chip-rose)] [--icon-chip-ring:var(--editor-chip-rose-ring)]",
} as const;

export type IconChipProps = HTMLAttributes<HTMLSpanElement> & {
  size?: ChipSize;
  tone?: keyof typeof TONE;
  tinted?: boolean;
};

export function IconChip({
  size = "md",
  tone = "slate",
  tinted = false,
  className,
  children,
  ...props
}: IconChipProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "glass-chip inline-flex shrink-0 items-center justify-center",
        tinted && "icon-chip-tinted",
        SIZE[size],
        TONE[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
