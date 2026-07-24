/**
 * Skeleton primitives — Anti-FOES (Flash Of Empty State) architecture.
 *
 * Wave 3 extraction: moved here from `src/components/ui/skeleton.tsx`, which
 * now re-exports these symbols so existing imports (`@/components/ui/skeleton`)
 * keep working across the tenant/kernel split.
 *
 * Geometry-first placeholders tuned to Elija OS's Apple-Premium tokens.
 * Every primitive renders the same `bg-muted/60 dark:bg-white/[0.06]` tint so
 * dark and light surfaces feel identical, and standard radii match the
 * real components they stand in for:
 *   - chip:   rounded-full
 *   - card:   rounded-2xl
 *   - tile:   rounded-xl
 *   - text:   rounded-md
 *
 * ─── SKELETON LAWS (Apple-Premium UX) ────────────────────────────────
 *   1. Container parity — route skeletons MUST wrap shimmer in the SAME
 *      real surface component (<Card>, etc.) the loaded view uses, so
 *      background colour, border, radius and padding don't flash when
 *      data resolves. `SkeletonCard` is therefore DEPRECATED for any
 *      top-level route skeleton — use the real container.
 *   2. Static text is NEVER skeletonized. Hardcoded headings, section
 *      labels, and metric labels render immediately as <h1>/<h2>/<label>.
 *      Only dynamically fetched VALUES shimmer.
 *   3. No fake interactives. Never render a shimmer shaped like a
 *      button, toggle, or chip-tap-target. Either omit the control
 *      entirely during the pending phase, or render the real component
 *      `disabled` without shimmer.
 * ─────────────────────────────────────────────────────────────────────
 */
import * as React from "react";

import { cn } from "../utils/cn";

/** Base shimmer block. All other primitives compose this. */
function Skeleton({
  className,
  shimmer = false,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { shimmer?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-md bg-muted/60 dark:bg-white/[0.06]",
        shimmer
          ? "relative overflow-hidden before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer_1.8s_infinite] before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent"
          : "animate-pulse",
        className,
      )}
      {...props}
    />
  );
}

/** Multiple text rows with realistic varying widths. */
function SkeletonText({
  lines = 1,
  widths,
  className,
  rowClassName,
}: {
  lines?: number;
  /** Tailwind width classes per line, cycled if shorter than `lines`. */
  widths?: string[];
  className?: string;
  rowClassName?: string;
}) {
  const ws = widths && widths.length > 0 ? widths : ["w-full", "w-4/5", "w-2/3"];
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={cn("h-3.5", ws[i % ws.length], rowClassName)} />
      ))}
    </div>
  );
}

/** Circular avatar / icon-tile placeholder. */
function SkeletonAvatar({
  size = 40,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Skeleton
      className={cn("shrink-0 rounded-full", className)}
      style={{ width: size, height: size }}
    />
  );
}

/** Pill / chip placeholder — mirrors RoutineChip and tag pill geometry. */
function SkeletonChip({
  className,
  width = 80,
}: {
  className?: string;
  width?: number;
}) {
  return (
    <Skeleton
      className={cn("h-8 rounded-full", className)}
      style={{ width }}
    />
  );
}

/** Rounded-xl image / thumbnail tile. */
function SkeletonTile({
  className,
  size = 56,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <Skeleton
      className={cn("rounded-xl", className)}
      style={{ width: size, height: size }}
    />
  );
}

/**
 * Rounded card container — for hero / settings / list cards.
 *
 * @deprecated For top-level route skeletons, use the real `<Card>`
 * component (or whatever wrapper the loaded view uses) instead, so the
 * background, border, and radius match exactly when data resolves
 * (Skeleton Law #1 — Container Parity). This primitive remains
 * available for nested non-card placeholders only.
 */
function SkeletonCard({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-2xl border border-border/60 bg-card/60 p-4",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Apple Settings row skeleton — icon tile + 2-line text. */
function SkeletonRow({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex items-center gap-3 rounded-2xl border border-border/60 bg-card/60 p-3",
        className,
      )}
    >
      <SkeletonTile size={44} />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3.5 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </div>
    </div>
  );
}

export {
  Skeleton,
  SkeletonText,
  SkeletonAvatar,
  SkeletonChip,
  SkeletonTile,
  SkeletonCard,
  SkeletonRow,
};
