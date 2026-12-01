import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays, Clock3, FileText, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { dispatchOpenDocument } from "@/components/admin/medical/MedicalDocumentDrawerProvider";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { IconChip } from "@/components/ui/icon-chip";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { listFutureItemsFn } from "@/server/futureTimeline.functions";

export type UpcomingMedicalItem = {
  id: string;
  title: string;
  notes: string | null;
  kind: "todo" | "appointment" | "reminder" | "milestone";
  dueDate: string | null;
  dueTime: string | null;
  sourceDocumentId: string | null;
};

export function UpcomingMedicalStrip({ items: suppliedItems, planDate, surface = "history" }: { items?: UpcomingMedicalItem[]; planDate?: string; surface?: "live" | "history" }) {
  const { t, i18n } = useTranslation(["history"]);
  const listItems = useServerFn(listFutureItemsFn);
  const [loadedItems, setLoadedItems] = useState<UpcomingMedicalItem[]>([]);
  const [loading, setLoading] = useState(suppliedItems === undefined);
  useEffect(() => {
    if (suppliedItems !== undefined) return;
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const result = await listItems({ data: { accessToken, limit: 60, dueDate: planDate } });
        if (!cancelled) setLoadedItems(result.items);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [listItems, planDate, suppliedItems]);
  const items = useMemo(
    () => (suppliedItems ?? loadedItems).filter((item) => item.kind === "appointment" && (!planDate || item.dueDate === planDate)).slice(0, 6),
    [loadedItems, planDate, suppliedItems],
  );
  if (loading) return <GlassPanel tone="slate" className="flex min-h-20 items-center justify-center" aria-busy="true"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden /></GlassPanel>;
  if (items.length === 0) return null;

  return (
    <GlassPanel tone={surface === "live" ? "ink" : "slate"} className="min-w-0 overflow-hidden p-3 sm:p-4">
      <div className="mb-2 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
        <IconChip tone="blue" size="md"><CalendarDays aria-hidden /></IconChip>
        <div className="min-w-0">
          <h3 className={surface === "live" ? "truncate text-base font-semibold text-primary-foreground" : "truncate text-base font-semibold text-foreground"}>{t("history:upcomingMedical.title")}</h3>
          <p className={surface === "live" ? "truncate text-sm text-primary-foreground/80" : "truncate text-sm text-slate-700"}>{t("history:upcomingMedical.subtitle")}</p>
        </div>
      </div>
      <div className="hide-scrollbar flex min-w-0 snap-x gap-2 overflow-x-auto overscroll-x-contain pb-1 touch-pan-x">
        {items.map((item) => {
          const dateLabel = item.dueDate
            ? new Date(`${item.dueDate}T12:00:00`).toLocaleDateString(i18n.language, { day: "numeric", month: "short" })
            : "";
          const content = (
            <>
              <IconChip size="sm" tone={item.sourceDocumentId ? "amber" : "blue"}>
                {item.sourceDocumentId ? <FileText aria-hidden /> : <CalendarDays aria-hidden />}
              </IconChip>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground">{item.title}</span>
                <span className="mt-0.5 flex items-center gap-1 text-sm text-slate-700">
                  <Clock3 className="h-3.5 w-3.5" aria-hidden />
                  {dateLabel}{item.dueTime ? ` · ${item.dueTime.slice(0, 5)}` : ""}
                </span>
                {item.notes ? <span className="mt-0.5 block truncate text-sm text-slate-700">{item.notes}</span> : null}
              </span>
            </>
          );
          return item.sourceDocumentId ? (
            <Button key={item.id} type="button" variant="ghost" onClick={() => dispatchOpenDocument(item.sourceDocumentId as string, item.dueDate)} className="glass-slate h-auto min-h-16 w-[15rem] shrink-0 snap-start justify-start gap-2 rounded-xl border border-border px-3 py-2 text-left shadow-sm">
              {content}
            </Button>
          ) : (
            <div key={item.id} className="glass-slate flex min-h-16 w-[15rem] shrink-0 snap-start items-center gap-2 rounded-xl border border-border px-3 py-2 text-left shadow-sm">
              {content}
            </div>
          );
        })}
      </div>
    </GlassPanel>
  );
}