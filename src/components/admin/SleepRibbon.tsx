/**
 * Phase 7.1 — SleepRibbon
 *
 * Reads the last 14 nights from `sleep_circadian_signals_daily` and renders a
 * horizontal ribbon of bars, one per night. Bar height encodes total sleep
 * minutes vs the 14-night max; color encodes alert state.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Moon } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

type Night = {
  day_date: string;
  sleep_minutes: number | null;
  sleep_score_avg: number | null;
  drift_minutes_vs_7d: number | null;
  alert_kind: string | null;
};

export function SleepRibbon() {
  const { t } = useTranslation(["settings"]);
  const [nights, setNights] = useState<Night[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void supabase
      .from("sleep_circadian_signals_daily")
      .select("day_date, sleep_minutes, sleep_score_avg, drift_minutes_vs_7d, alert_kind")
      .order("day_date", { ascending: false })
      .limit(14)
      .then(({ data }) => {
        if (cancelled) return;
        const rows = ((data ?? []) as Night[]).slice().reverse();
        setNights(rows);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const maxMin = Math.max(540, ...(nights ?? []).map((n) => n.sleep_minutes ?? 0));
  const last = nights && nights.length > 0 ? nights[nights.length - 1] : null;

  return (
    <section className="rounded-3xl border border-border glass-slate p-4">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-500">
          <Moon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">
            {t("settings:agent.sleepRibbon.title")}
          </h3>
          <p className="text-sm text-muted-foreground">
            {t("settings:agent.sleepRibbon.subtitle")}
          </p>
        </div>
      </div>

      {!nights ? null : nights.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border bg-background/60 p-3 text-sm text-muted-foreground">
          {t("settings:agent.sleepRibbon.empty")}
        </p>
      ) : (
        <>
          <div className="mt-4 flex h-20 items-end gap-1">
            {nights.map((n) => {
              const mins = n.sleep_minutes ?? 0;
              const h = Math.max(6, Math.round((mins / maxMin) * 80));
              const color =
                n.alert_kind === "two_short_nights"
                  ? "bg-amber-500"
                  : n.alert_kind === "bedtime_drift"
                    ? "bg-orange-400"
                    : mins >= 540
                      ? "bg-emerald-500"
                      : "bg-muted-foreground/40";
              return (
                <div
                  key={n.day_date}
                  title={`${n.day_date} — ${mins} min${n.alert_kind ? ` (${n.alert_kind})` : ""}`}
                  className={cn("flex-1 rounded-sm", color)}
                  style={{ height: `${h}px` }}
                />
              );
            })}
          </div>
          {last ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full border border-border bg-background/60 px-2 py-0.5 text-muted-foreground">
                {t("settings:agent.sleepRibbon.minutesShort", { count: last.sleep_minutes ?? 0 })}
              </span>
              {typeof last.drift_minutes_vs_7d === "number" && last.drift_minutes_vs_7d !== 0 ? (
                <span className="rounded-full border border-border bg-background/60 px-2 py-0.5 text-muted-foreground">
                  {last.drift_minutes_vs_7d > 0
                    ? t("settings:agent.sleepRibbon.driftEarlier", {
                        count: last.drift_minutes_vs_7d,
                      })
                    : t("settings:agent.sleepRibbon.driftLater", {
                        count: Math.abs(last.drift_minutes_vs_7d),
                      })}
                </span>
              ) : null}
              {last.alert_kind === "two_short_nights" ? (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700">
                  {t("settings:agent.sleepRibbon.alertShortNight")}
                </span>
              ) : null}
              {last.alert_kind === "bedtime_drift" ? (
                <span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-orange-700">
                  {t("settings:agent.sleepRibbon.alertDrift")}
                </span>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
