import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, ChevronRight, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { LocalizedLabel } from "@/components/i18n/LocalizedLabel";

import type { CompletedEntry } from "./CompletedEntry";

/**
 * Single thin "Done so far today" strip used by Admin Live AND Kid View.
 *
 * Tap → Vaul drawer listing every individual completed activity (planned and
 * spontaneous). Designed to be Spontaneous-Toolbox-ready: entries from
 * unplanned items just slot in via the same `CompletedEntry` shape.
 *
 * The strip itself is decoupled from the timeline waterfall, so injecting
 * spontaneous entries never reflows the planned slots.
 */
export type CompletedStripDrawerProps = {
  entries: CompletedEntry[];
  onUndo?: (entryId: string) => void | Promise<void>;
  className?: string;
};

export function CompletedStripDrawer({ entries, onUndo, className }: CompletedStripDrawerProps) {
  const { t } = useTranslation(["live", "common"]);
  const [open, setOpen] = useState(false);

  const sorted = useMemo(
    () => [...entries].sort((a, b) => (a.completedAt < b.completedAt ? 1 : -1)),
    [entries],
  );

  if (entries.length === 0) return null;

  // Up to 4 chips inline — names/icons preview.
  const preview = sorted.slice(0, 4);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "group flex w-full items-center gap-2 rounded-lg border border-border/70 glass-slate px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:glass-slate",
          className,
        )}
        aria-label={t("live:completedStrip.openLabel", "Show completed today")}
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden />
        <span className="font-semibold text-foreground">{entries.length}</span>
        <span className="hidden sm:inline">{t("live:completedStrip.label", "done today")}</span>
        <span className="ml-1 flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
          {preview.map((e) => (
            <span
              key={e.id}
              className="inline-flex items-center gap-1 truncate rounded-md bg-background/60 px-1.5 py-0.5 text-sm line-through opacity-70"
            >
              {e.symbol ? <span aria-hidden>{e.symbol}</span> : null}
              <span className="truncate"><LocalizedLabel id={null} text={e.label} /></span>
            </span>
          ))}
        </span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" />
      </button>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="max-h-[80vh]">
          <DrawerHeader>
            <DrawerTitle>
              {t("live:completedStrip.title", "Completed today")}{" "}
              <span className="text-muted-foreground">({entries.length})</span>
            </DrawerTitle>
          </DrawerHeader>
          <ul className="flex max-h-[60vh] flex-col gap-1 overflow-y-auto px-4 pb-6">
            {sorted.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-md bg-muted/20 px-3 py-2 text-sm"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  {entry.symbol ? (
                    <span className="text-base" aria-hidden>
                      {entry.symbol}
                    </span>
                  ) : null}
                  <span className="truncate line-through opacity-70"><LocalizedLabel id={null} text={entry.label} /></span>
                  {entry.source === "spontaneous" ? (
                    <span className="rounded-full bg-amber-500/10 px-1.5 py-0.5 text-sm font-medium uppercase tracking-wide text-amber-600">
                      {t("live:completedStrip.spontaneous", "spontaneous")}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                  {formatTime(entry.completedAt)}
                </span>
                {onUndo ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-sm"
                    onClick={() => void onUndo(entry.id)}
                    aria-label={t("common:undo", "Undo")}
                  >
                    <RotateCcw className="h-3 w-3" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString("de-DE", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Berlin",
    });
  } catch {
    return "";
  }
}
