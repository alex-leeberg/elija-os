/**
 * One planning day as a fullscreen surface that grows out of the tapped
 * horizon tile (same motion as the Talker overlay) and closes with one X.
 * Coloured by its place on the horizon: tomorrow = the landing's mid blue,
 * the day after = pastel blue, later days = ice. Same day planner as Live —
 * just without Now box, past/after splits and family chat.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { format, parseISO } from "date-fns";

import { FullscreenModal } from "@/components/ui/fullscreen-modal";
import { dateLocaleFor } from "@/lib/i18n/dateLocale";
import { cn } from "@/lib/utils";
import { AdminQueue, type PlanDayTone } from "@/routes/admin.plan.day";

import type { OpenPlanDay } from "./PlanHorizonCard";

const TONE_CLASS: Record<PlanDayTone, string> = {
  tomorrow: "theme-blue plan-horizon-tomorrow",
  day2: "theme-default plan-horizon-day2",
  later: "theme-default plan-horizon-later",
};

export function PlanDayOverlay({ day, onClose }: { day: OpenPlanDay | null; onClose: () => void }) {
  const { t, i18n } = useTranslation(["planner"]);
  // Keep the last day while the close animation runs.
  const [shown, setShown] = useState<OpenPlanDay | null>(day);
  useEffect(() => {
    if (day) setShown(day);
  }, [day]);
  const current = day ?? shown;
  const title = !current
    ? ""
    : current.tone === "tomorrow"
      ? t("planner:horizon.tomorrow")
      : current.tone === "day2"
        ? t("planner:horizon.dayAfter")
        : format(parseISO(current.date), "EEEE", { locale: dateLocaleFor(i18n.language) });
  const description = current
    ? format(parseISO(current.date), current.tone === "later" ? "d. MMMM yyyy" : "EEEE, d. MMMM", {
        locale: dateLocaleFor(i18n.language),
      })
    : undefined;

  return (
    <FullscreenModal
      open={Boolean(day)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      description={description}
      origin={current?.origin ?? null}
      contentClassName={cn(
        "[--planner-sticky-top:0px]",
        current ? TONE_CLASS[current.tone] : "theme-default",
      )}
      headerClassName="plan-day-header border-b-0"
      titleClassName="text-2xl font-bold"
      descriptionClassName="plan-day-header-muted text-base"
      closeClassName="plan-day-close"
    >
      <div className="px-3 pb-24 pt-2" data-plan-day-tone={current?.tone}>
        {current ? (
          <AdminQueue key={current.date} embedded fixedDate={current.date} tone={current.tone} />
        ) : null}
      </div>
    </FullscreenModal>
  );
}
