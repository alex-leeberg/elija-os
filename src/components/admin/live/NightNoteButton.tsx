/**
 * Night note: opens the existing AutoLog note question for the bedtime card
 * without completing it — the night stays running. Presentation only.
 */
import { useState } from "react";
import { NotebookPen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AutoLogDrawer } from "@/components/live/AutoLogDrawer";
import { cn } from "@/lib/utils";

export function NightNoteButton({
  itemId,
  label,
  withText = false,
  className,
}: {
  itemId?: string | null;
  label?: string | null;
  withText?: boolean;
  className?: string;
}) {
  const { t } = useTranslation(["live"]);
  const [open, setOpen] = useState(false);
  const text = t("live:kidNight.note");
  return (
    <>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
        aria-label={text}
        title={text}
        className={cn(
          "focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-indigo-200 bg-white text-indigo-900 shadow-sm transition-colors hover:bg-indigo-50",
          withText ? "px-4 text-base font-semibold" : "w-11",
          className,
        )}
      >
        <NotebookPen className="h-5 w-5" aria-hidden />
        {withText ? <span>{text}</span> : null}
      </button>
      {open ? (
        <AutoLogDrawer
          open
          onOpenChange={setOpen}
          kind="note"
          plannedDayItemId={itemId ?? null}
          activityLabel={label ?? null}
        />
      ) : null}
    </>
  );
}
