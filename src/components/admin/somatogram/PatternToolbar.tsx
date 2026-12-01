/**
 * "Mustererkennung" toolbar — sits directly under the Somatogram chart.
 *
 * Two toggle rows (Apple-Premium UX laws: Switch primitive, not checkbox):
 *  1. Vacations (Ferien)     — toggle + RegionPickerDrawer
 *  2. Life events            — toggle + "Add event" button
 *
 * The toolbar is purely presentational — state lives in the route, so the
 * SomatogramChart can clip overlays to the active viewport via useMemo.
 */
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  GERMAN_REGIONS,
  RegionPickerDrawer,
} from "@/components/admin/RegionPickerDrawer";

export type PatternToolbarProps = {
  vacationsOn: boolean;
  onToggleVacations: (on: boolean) => void;
  regionCode: string;
  onRegionChange: (code: string) => void;
  lifeEventsOn: boolean;
  onToggleLifeEvents: (on: boolean) => void;
  onAddLifeEvent: () => void;
};

export function PatternToolbar({
  vacationsOn,
  onToggleVacations,
  regionCode,
  onRegionChange,
  lifeEventsOn,
  onToggleLifeEvents,
  onAddLifeEvent,
}: PatternToolbarProps) {
  const { t } = useTranslation("history");
  const regionLabel =
    GERMAN_REGIONS.find((r) => r.code === regionCode)?.label ?? regionCode;

  return (
    <section
      aria-label={t("history:somatogram.patterns.title", {
        defaultValue: "Mustererkennung",
      })}
      className="flex flex-col gap-2 rounded-2xl border border-border glass-slate p-3 shadow-sm"
    >
      <h2 className="text-base font-semibold tracking-tight text-foreground">
        {t("history:somatogram.patterns.title", { defaultValue: "Mustererkennung" })}
      </h2>

      {/* Row A — Vacations */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/60 p-3">
        <label
          htmlFor="patterns-vacations-toggle"
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
        >
          <Switch
            id="patterns-vacations-toggle"
            checked={vacationsOn}
            onCheckedChange={onToggleVacations}
            aria-label={t("history:somatogram.patterns.vacations", {
              defaultValue: "Ferien",
            })}
          />
          <span className="truncate text-sm font-medium">
            {t("history:somatogram.patterns.vacations", { defaultValue: "Ferien" })}
          </span>
        </label>
        <div className="w-[58%] max-w-[220px] shrink-0">
          <RegionPickerDrawer
            value={regionCode}
            onChange={onRegionChange}
            title={t("history:somatogram.patterns.regionTitle", {
              defaultValue: "Bundesland",
            })}
            triggerClassName="h-9"
          />
        </div>
      </div>

      {/* Row B — Life events */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/60 p-3">
        <label
          htmlFor="patterns-events-toggle"
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
        >
          <Switch
            id="patterns-events-toggle"
            checked={lifeEventsOn}
            onCheckedChange={onToggleLifeEvents}
            aria-label={t("history:somatogram.patterns.lifeEvents", {
              defaultValue: "Einschneidende Events",
            })}
          />
          <span className="truncate text-sm font-medium">
            {t("history:somatogram.patterns.lifeEvents", {
              defaultValue: "Einschneidende Events",
            })}
          </span>
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 shrink-0 gap-1.5"
          onClick={onAddLifeEvent}
        >
          <Plus className="h-4 w-4" aria-hidden />
          {t("history:somatogram.patterns.addEvent", {
            defaultValue: "Event hinzufügen",
          })}
        </Button>
      </div>

      <p className="text-sm text-muted-foreground">
        {t("history:somatogram.patterns.regionActive", {
          defaultValue: "Aktive Region",
        })}
        : <span className="font-medium text-foreground">{regionLabel}</span>
      </p>
    </section>
  );
}
