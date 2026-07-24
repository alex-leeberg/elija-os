import { CheckCircle2, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ConceptIcon } from "@/components/admin/ConceptIcon";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import type { CompletedPlannedItem } from "@/lib/sync/useCompletedPlannedDay";

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "--:--";
  }
}

export type CompletedTodayDrawerProps = {
  items: CompletedPlannedItem[];
  onUndo: (itemId: string, label: string) => void;
};

/**
 * Phase 1 — Replaces the inline "Heute erledigt" list on /admin/live with a
 * narrow trigger button that mirrors the Geteilter-Kalender button styling
 * (bg-admin-interactive, white text). Tap opens a Vaul drawer at ~85vh
 * containing the full struck-through, scrollable completed list.
 *
 * Backend logic (Undo, realtime refresh) is unchanged — only the UI shell.
 */
export function CompletedTodayDrawer({ items, onUndo }: CompletedTodayDrawerProps) {
  const { t } = useTranslation("live");
  const count = items.length;

  return (
    <Drawer>
      <DrawerTrigger asChild>
        <button
          type="button"
          className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900 px-3 text-xs font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
          disabled={count === 0}
        >
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t("completedDrawer.trigger", { count, defaultValue: "Heute erledigt ({{count}})" })}
          </span>
          <span className="text-[10px] opacity-80">
            {t("completedDrawer.tapToView", { defaultValue: "tap to view" })}
          </span>
        </button>
      </DrawerTrigger>
      <DrawerContent className="max-h-[85vh]">
        <DrawerHeader>
          <DrawerTitle>
            {t("completedDrawer.title", { defaultValue: "Heute erledigt" })} ({count})
          </DrawerTitle>
          <DrawerDescription>
            {t("completedDrawer.description", {
              defaultValue: "Today's completed steps. Tap Undo to move one back to the queue.",
            })}
          </DrawerDescription>
        </DrawerHeader>
        <ul className="flex flex-col gap-2 overflow-y-auto px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {items.length === 0 ? (
            <li className="rounded-xl border border-border/60 bg-muted/30 p-4 text-center text-sm text-muted-foreground">
              {t("completedDrawer.empty", { defaultValue: "Nothing completed yet." })}
            </li>
          ) : (
            items.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-2 rounded-xl border border-border/60 bg-card px-3 py-2 text-sm text-foreground"
              >
                <ConceptIcon
                  conceptId={item.conceptId}
                  fallbackGlyph={item.symbol}
                  size="sm"
                />
                <span className="flex-1 truncate line-through opacity-70">{item.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatTime(item.completedAt)}
                </span>
                <button
                  type="button"
                  onClick={() => onUndo(item.id, item.label)}
                  title={t("completed.undoTitle")}
                  className="ml-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary transition hover:bg-primary/10"
                >
                  <RotateCcw className="h-3 w-3" /> {t("completed.undo")}
                </button>
              </li>
            ))
          )}
        </ul>
      </DrawerContent>
    </Drawer>
  );
}
