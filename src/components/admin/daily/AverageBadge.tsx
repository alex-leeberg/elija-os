import { cn } from "@/lib/utils";

export type AverageBadgeProps = {
  /** Numeric average across admin entries (e.g., 3.5). Null = no numeric data. */
  avg: number | null;
  /** Number of contributing entries. */
  count: number;
  /** Optional unit suffix (e.g., "/5"). */
  suffix?: string;
  className?: string;
};

/**
 * Shows the rolled-up average for a metric across multiple admins.
 * Hidden when count < 2 (no rollup needed for a single entry).
 */
export function AverageBadge({ avg, count, suffix = "/5", className }: AverageBadgeProps) {
  if (count < 2) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground",
        className,
      )}
      title={`Average across ${count} admins`}
    >
      <span aria-hidden>Ø</span>
      <span>
        {avg !== null ? avg.toFixed(1) : "—"}
        {avg !== null ? suffix : ""}
      </span>
      <span className="text-muted-foreground/70">· {count}</span>
    </span>
  );
}
