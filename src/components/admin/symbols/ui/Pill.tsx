/**
 * Pill.tsx — the shared chip for tags, filters and counts.
 *
 * Filled when active, tinted-transparent when not. No hard borders: the whole
 * Symbols section is border-free by design.
 */

import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

type Tone = "neutral" | "primary" | "success" | "warning" | "destructive" | "deep";

const TONES: Record<Tone, { on: string; off: string }> = {
  neutral: { on: "bg-foreground text-background", off: "bg-muted text-muted-foreground" },
  primary: { on: "bg-primary text-primary-foreground", off: "bg-primary/10 text-primary" },
  success: {
    on: "bg-emerald-600 text-white",
    off: "bg-emerald-500/12 text-emerald-700",
  },
  warning: {
    on: "bg-amber-500 text-white",
    off: "bg-amber-500/15 text-amber-700",
  },
  destructive: {
    on: "bg-destructive text-destructive-foreground",
    off: "bg-destructive/12 text-destructive",
  },
  /* For chips that sit on a DARK panel: a black "active" chip disappears into
     the navy background, so the selected one turns bright instead. */
  deep: {
    on: "bg-white text-slate-900 ring-1 ring-white/80",
    off: "bg-white/12 text-white ring-1 ring-white/25",
  },
};

export function Pill({
  children,
  tone = "neutral",
  active = false,
  size = "md",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  active?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-semibold",
        size === "sm" ? "h-7 px-2.5 text-sm" : "h-9 px-3.5 text-sm",
        active ? TONES[tone].on : TONES[tone].off,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PillButton({
  children,
  tone = "neutral",
  active = false,
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: Tone;
  active?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold transition-colors",
        size === "sm" ? "h-8 px-3 text-sm" : "h-9 px-3.5 text-sm",
        active ? TONES[tone].on : cn(TONES[tone].off, "hover:brightness-95"),
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
