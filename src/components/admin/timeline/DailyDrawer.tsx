import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { DayFeedView, DAY_FEED_FILTERS, type DayFeedFilter } from "@/components/admin/history/DayFeedView";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import type { DayEnergySnapshot } from "@/types/daySnapshot";
import { cn } from "@/lib/utils";
import { UpcomingMedicalStrip, type UpcomingMedicalItem } from "@/components/admin/medical/UpcomingMedicalStrip";

export type DailyDrawerDay = {
  dayDate: string;
  dominantSymbolSetId: string | null;
  energySnapshot: DayEnergySnapshot | null;
  isFuture?: boolean;
  futureItems?: UpcomingMedicalItem[];
};

export function DailyDrawer({ day, onOpenChange }: { day: DailyDrawerDay | null; onOpenChange: (open: boolean) => void }) {
  const { t, i18n } = useTranslation(["history"]);
  const [filter, setFilter] = useState<DayFeedFilter>("all");
  const dayDate = day?.dayDate ?? null;

  useEffect(() => {
    if (!day) setFilter("all");
  }, [day]);

  const headerDate = dayDate
    ? new Date(`${dayDate}T12:00:00`).toLocaleDateString(i18n.language, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <Drawer open={day !== null} onOpenChange={onOpenChange}>
      <DrawerContent className="h-[88vh]">
        <DrawerHeader className="px-4 pb-2 pt-2 sm:px-6">
          <div className="text-left">
            <DrawerTitle>{headerDate}</DrawerTitle>
            <DrawerDescription>{day?.isFuture ? t("history:upcomingMedical.daySubtitle") : t("history:dayFeed.subtitle")}</DrawerDescription>
          </div>
          {!day?.isFuture ? <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t("history:dayFeed.filterLabel")}>
            {DAY_FEED_FILTERS.map((key) => (
              <button key={key} type="button" onClick={() => setFilter(key)} aria-pressed={filter === key} className={cn("min-h-11 rounded-full px-3.5 text-sm font-semibold transition-colors", filter === key ? "bg-foreground text-background" : "glass-slate border border-border text-slate-700")}>{t(`history:dayFeed.filter.${key}`)}</button>
            ))}
          </div> : null}
        </DrawerHeader>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-6 sm:px-5">
          {dayDate && day?.isFuture ? (
            <UpcomingMedicalStrip items={day.futureItems ?? []} />
          ) : dayDate ? (
            <DayFeedView dayKey={dayDate} filter={filter} dominantSymbolSetId={day?.dominantSymbolSetId ?? null} energySnapshot={day?.energySnapshot ?? null} />
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}