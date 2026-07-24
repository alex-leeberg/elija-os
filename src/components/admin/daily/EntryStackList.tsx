import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export type StackEntry = {
  id: string;
  createdBy: string;
  createdByName: string | null;
  avatarUrl?: string | null;
  /** Compact summary line, e.g. "Sleep 4/5" or "Notes — Slept well…". */
  summary: string;
  /** Optional secondary label (timestamp, etc.). */
  meta?: string;
  /** True when this row belongs to the current viewer (enables editing). */
  isOwn?: boolean;
};

export type EntryStackListProps = {
  entries: StackEntry[];
  /** Click handler — only fires for `isOwn` rows. */
  onEdit?: (entry: StackEntry) => void;
  emptyLabel?: string;
  className?: string;
};

/**
 * Vertically stacked list of admin entries for a single metric on a single day.
 * Each row shows: avatar · name · summary · (edit if own).
 */
export function EntryStackList({ entries, onEdit, emptyLabel, className }: EntryStackListProps) {
  if (entries.length === 0) {
    return emptyLabel ? (
      <p className={cn("text-xs text-muted-foreground", className)}>{emptyLabel}</p>
    ) : null;
  }

  return (
    <ul className={cn("flex flex-col gap-1.5", className)}>
      {entries.map((entry) => {
        const initial = (entry.createdByName ?? "?").trim().charAt(0).toUpperCase() || "?";
        const interactive = Boolean(entry.isOwn && onEdit);
        const Tag = interactive ? "button" : "div";
        return (
          <li key={entry.id}>
            <Tag
              type={interactive ? "button" : undefined}
              onClick={interactive ? () => onEdit?.(entry) : undefined}
              className={cn(
                "flex w-full items-center gap-2 rounded-xl border border-border/60 bg-card px-2.5 py-1.5 text-left text-xs",
                interactive && "transition-colors hover:bg-accent",
              )}
            >
              <Avatar className="h-6 w-6">
                {entry.avatarUrl ? (
                  <AvatarImage src={entry.avatarUrl} alt={entry.createdByName ?? ""} />
                ) : null}
                <AvatarFallback className="text-[10px]">{initial}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-foreground">
                  {entry.createdByName ?? "Unknown admin"}
                </div>
                <div className="truncate text-muted-foreground">{entry.summary}</div>
              </div>
              {entry.meta ? (
                <span className="shrink-0 text-[10px] text-muted-foreground">{entry.meta}</span>
              ) : null}
            </Tag>
          </li>
        );
      })}
    </ul>
  );
}
