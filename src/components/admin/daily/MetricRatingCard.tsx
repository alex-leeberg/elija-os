import { useState, type ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { AverageBadge } from "./AverageBadge";
import { EntryStackList, type StackEntry } from "./EntryStackList";
import { SaveFeedbackBadge, type SaveFeedbackState } from "./SaveFeedbackBadge";

export type MetricRatingCardProps = {
  title: string;
  icon?: ReactNode;
  /** The viewer's own current value (1-5) or null if not yet logged. */
  ownValue: number | null;
  /** Other admins' entries (excluding viewer). Drives the StackList + AverageBadge. */
  otherEntries: StackEntry[];
  /** Avg + count for the AverageBadge (covers ALL entries incl. viewer's). */
  avg: number | null;
  totalCount: number;
  /** Save state for the viewer's pending mutation. */
  feedbackState: SaveFeedbackState;
  viewerName?: string | null;
  viewerAvatarUrl?: string | null;
  onSelect: (value: number) => void;
  onBearHoldComplete?: () => void;
  onArchive?: () => void;
  /** Override min/max range — defaults to 1..5. */
  min?: number;
  max?: number;
  className?: string;
};

/**
 * Generic 1–5 rating card used by Sleep, Mood, and Bowel.
 * UX: chips visible until ownValue is set; then collapses into a "Your entry: X" pill
 * with the SaveFeedbackBadge. Tap the pill (or the pencil) to expand and edit.
 */
export function MetricRatingCard({
  title,
  icon,
  ownValue,
  otherEntries,
  avg,
  totalCount,
  feedbackState,
  viewerName,
  viewerAvatarUrl,
  onSelect,
  onBearHoldComplete,
  onArchive,
  min = 1,
  max = 5,
  className,
}: MetricRatingCardProps) {
  const [forceExpanded, setForceExpanded] = useState(false);
  const collapsed = ownValue !== null && !forceExpanded;
  const range: number[] = [];
  for (let i = min; i <= max; i++) range.push(i);

  return (
    <section
      className={cn(
        "rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm",
        className,
      )}
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {icon ? <span className="text-base leading-none">{icon}</span> : null}
          <h3 className="text-sm font-semibold tracking-normal">{title}</h3>
        </div>
        <AverageBadge avg={avg} count={totalCount} suffix={`/${max}`} />
      </header>

      {collapsed ? (
        <button
          type="button"
          onClick={() => setForceExpanded(true)}
          className="mt-3 flex w-full items-center justify-between gap-2 rounded-full border border-border bg-background px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
          aria-label={`Edit your ${title} entry`}
        >
          <span className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Your entry</span>
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground">
              {ownValue}
            </span>
          </span>
          <span className="flex items-center gap-2">
            <SaveFeedbackBadge
              state={feedbackState}
              adminName={viewerName}
              adminAvatarUrl={viewerAvatarUrl}
              onBearHoldComplete={onBearHoldComplete}
            />
            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
            {onArchive ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(`Archive your ${title} entry?`)) onArchive();
                }}
                className="rounded-full p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label={`Archive ${title} entry`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </span>
        </button>
      ) : (
        <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${range.length}, minmax(0, 1fr))` }}>
          {range.map((n) => {
            const selected = ownValue === n;
            return (
              <button
                key={n}
                type="button"
                onClick={() => {
                  onSelect(n);
                  setForceExpanded(false);
                }}
                className={cn(
                  "h-10 rounded-full border text-sm font-semibold transition-colors",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-accent",
                )}
                aria-pressed={selected}
              >
                {n}
              </button>
            );
          })}
        </div>
      )}

      {ownValue !== null && forceExpanded ? (
        <div className="mt-2 flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setForceExpanded(false)}
            className="h-7 text-xs"
          >
            Done
          </Button>
        </div>
      ) : null}

      {otherEntries.length > 0 ? (
        <div className="mt-3 border-t border-border/60 pt-3">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Other admins
          </p>
          <EntryStackList entries={otherEntries} />
        </div>
      ) : null}
    </section>
  );
}
