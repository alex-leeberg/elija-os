import { useEffect, useState } from "react";
import { NotebookPen, Pencil, Trash2 } from "lucide-react";

import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { EntryStackList, type StackEntry } from "./EntryStackList";
import { SaveFeedbackBadge, type SaveFeedbackState } from "./SaveFeedbackBadge";

export type MetricCardNotesProps = {
  ownValue: string | null;
  otherEntries: StackEntry[];
  feedbackState: SaveFeedbackState;
  viewerName?: string | null;
  viewerAvatarUrl?: string | null;
  onSave: (text: string) => void;
  onBearHoldComplete?: () => void;
  onArchive?: () => void;
  className?: string;
};

export function MetricCardNotes({
  ownValue,
  otherEntries,
  feedbackState,
  viewerName,
  viewerAvatarUrl,
  onSave,
  onBearHoldComplete,
  onArchive,
  className,
}: MetricCardNotesProps) {
  const [forceExpanded, setForceExpanded] = useState(false);
  const [draft, setDraft] = useState(ownValue ?? "");

  useEffect(() => {
    if (!forceExpanded) setDraft(ownValue ?? "");
  }, [ownValue, forceExpanded]);

  const collapsed = !!ownValue?.trim() && !forceExpanded;

  return (
    <section
      className={cn(
        "rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm",
        className,
      )}
    >
      <header className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold tracking-normal">
          <NotebookPen className="h-4 w-4" aria-hidden /> Notes
        </h3>
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
          {otherEntries.length + (ownValue?.trim() ? 1 : 0)} entries
        </span>
      </header>

      {collapsed ? (
        <button
          type="button"
          onClick={() => setForceExpanded(true)}
          className="mt-3 flex w-full items-start justify-between gap-2 rounded-2xl border border-border bg-background px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Your entry
            </span>
            <span className="line-clamp-2 text-foreground">{ownValue}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2 pt-0.5">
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
                  if (window.confirm("Archive your notes entry?")) onArchive();
                }}
                className="rounded-full p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label="Archive notes entry"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </span>
        </button>
      ) : (
        <div className="mt-3 space-y-2">
          <TextDrawerField
            value={draft}
            onChange={(next) => setDraft(next.slice(0, 2000))}
            placeholder="What's worth remembering today?"
            label="Notes"
            maxLength={2000}
          />
          <div className="flex items-center justify-between gap-2">
            <SaveFeedbackBadge
              state={feedbackState}
              adminName={viewerName}
              adminAvatarUrl={viewerAvatarUrl}
              onBearHoldComplete={onBearHoldComplete}
            />
            <div className="flex items-center gap-2">
              {ownValue?.trim() ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDraft(ownValue);
                    setForceExpanded(false);
                  }}
                >
                  Cancel
                </Button>
              ) : null}
              <Button
                size="sm"
                disabled={!draft.trim() || draft.trim() === (ownValue ?? "").trim()}
                onClick={() => {
                  onSave(draft.trim());
                  setForceExpanded(false);
                }}
              >
                Save
              </Button>
            </div>
          </div>
        </div>
      )}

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
