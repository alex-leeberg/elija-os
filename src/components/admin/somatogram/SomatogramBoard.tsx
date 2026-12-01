/**
 * Somatogram board — extracted out of `/admin/somatogram` so the Brain
 * dashboard (`/admin/brain?view=somatogram`) can render the exact same chart
 * surface underneath its Hero header. The route stays a thin alias.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Crosshair, Hand } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { getGrowthObservationsFn } from "@/server/growthObservations.functions";
import type { GrowthObservationsResult } from "@/server/growthObservations.server";
import { SomatogramChart } from "@/components/admin/SomatogramChart";
import { TimelineShellHeader } from "@/components/admin/timeline/TimelineShellHeader";
import { RemindersDrawer } from "@/components/admin/RemindersDrawer";
import { computeMeltdownRiskFn } from "@/server/memory.functions";
import { PatternToolbar } from "@/components/admin/somatogram/PatternToolbar";
import { LifeEventDrawer } from "@/components/admin/somatogram/LifeEventDrawer";
import { getVacationWindows } from "@/lib/medical/holidays/germanSchoolHolidays";
import { listLifeEventsFn } from "@/server/lifeEvents.functions";
import { cn } from "@/lib/utils";
import { GlassPanel } from "@/components/ui/glass-panel";
import { MedicalDisclaimer } from "@/components/support/MedicalDisclaimer";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

export function SomatogramBoard({
  hideTitle,
  timelineTo,
}: {
  hideTitle?: boolean;
  timelineTo?: "/admin/timeline" | "/admin/brain";
}) {
  const { t } = useTranslation(["history"]);
  const loadFn = useServerFn(getGrowthObservationsFn);
  const riskFn = useServerFn(computeMeltdownRiskFn);
  const [metric, setMetric] = useState<"weight" | "height">("weight");
  const [interactionMode, setInteractionMode] = useState<"pan" | "inspect">("inspect");
  const [navState, setNavState] = useState<{
    canPrev: boolean;
    canNext: boolean;
    goPrev: () => void;
    goNext: () => void;
  }>({ canPrev: false, canNext: false, goPrev: () => {}, goNext: () => {} });

  const [data, setData] = useState<GrowthObservationsResult | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  // Pattern Recognition toolbar state — both toggles default OFF so the
  // initial chart paint is unchanged (zero regression risk).
  const [vacationsOn, setVacationsOn] = useState(false);
  const [lifeEventsOn, setLifeEventsOn] = useState(false);
  const [regionCode, setRegionCode] = useState<string>(() => {
    if (typeof window === "undefined") return "DE-BY";
    return localStorage.getItem("somatogram:region") ?? "DE-BY";
  });
  const [addEventOpen, setAddEventOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("somatogram:region", regionCode);
    }
  }, [regionCode]);

  const listEventsFn = useServerFn(listLifeEventsFn);
  const lifeEventsQuery = useQuery({
    queryKey: ["life-events"],
    queryFn: async () => {
      const { data: sess } = await supabase.auth.getSession();
      const accessToken = sess.session?.access_token;
      if (!accessToken) return [];
      try {
        return await listEventsFn({ data: { accessToken } });
      } catch {
        return [];
      }
    },
    staleTime: 5 * 60 * 1000,
  });

  // Share the same risk signal as /admin/timeline so the Info-disc glow is
  // identical across both routes.
  const riskQuery = useQuery({
    queryKey: ["timeline-risk-signal"],
    queryFn: async () => {
      const { data: sess } = await supabase.auth.getSession();
      const accessToken = sess.session?.access_token;
      if (!accessToken) return null;
      try {
        return await riskFn({ data: { accessToken } });
      } catch {
        return null;
      }
    },
    staleTime: 5 * 60 * 1000,
  });
  const riskBand = (riskQuery.data as { band?: "low" | "moderate" | "elevated" | "high" } | null)?.band ?? null;

  const load = useCallback(
    async (m: "weight" | "height") => {
      setStatus("loading");
      setError(null);
      try {
        const { data: sess } = await supabase.auth.getSession();
        const accessToken = sess.session?.access_token;
        if (!accessToken) throw new Error("admin-auth-required");
        const result = await loadFn({ data: { accessToken, metric: m } });
        setData(result);
        setStatus("idle");
      } catch (e) {
        setStatus("error");
        setError(e instanceof Error ? e.message : "somatogram-load-failed");
      }
    },
    [loadFn],
  );

  useEffect(() => {
    void load(metric);
  }, [load, metric]);

  // Derive overlay arrays in age-months space (the chart's X axis).
  const dob = data?.dateOfBirth ?? null;
  const vacationBands = useMemo(() => {
    if (!vacationsOn || !dob) return [] as Array<{
      id: string;
      startAgeMonths: number;
      endAgeMonths: number;
      name: string;
    }>;
    const dobDate = new Date(`${dob}T00:00:00Z`);
    if (!Number.isFinite(dobDate.getTime())) return [];
    return getVacationWindows(regionCode).map((v, idx) => {
      const start = monthsBetween(dobDate, new Date(`${v.start}T00:00:00Z`));
      const end = monthsBetween(dobDate, new Date(`${v.end}T00:00:00Z`));
      return {
        id: `${regionCode}-${idx}`,
        startAgeMonths: start,
        endAgeMonths: end,
        name: v.name,
      };
    });
  }, [vacationsOn, regionCode, dob]);

  const lifeEvents = useMemo(() => {
    if (!lifeEventsOn || !dob) return [] as Array<{
      id: string;
      ageMonths: number;
      title: string;
      occurredOn: string;
    }>;
    const dobDate = new Date(`${dob}T00:00:00Z`);
    if (!Number.isFinite(dobDate.getTime())) return [];
    return (lifeEventsQuery.data ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      occurredOn: e.occurredOn,
      ageMonths: monthsBetween(dobDate, new Date(`${e.occurredOn}T00:00:00Z`)),
    }));
  }, [lifeEventsOn, dob, lifeEventsQuery.data]);

  return (
    <section className="flex flex-1 flex-col gap-5 pb-12 min-w-0 max-w-full">
      <TimelineShellHeader
        activeView="somatogram"
        hideTitle={hideTitle}
        timelineTo={timelineTo}
        riskBand={riskBand}
        onOpenInfo={() => setInfoOpen(true)}
        onOpenReminders={() => setRemindersOpen(true)}
        interactionModeSlot={
          data?.dateOfBirth && data.points.length > 0 ? (
            <div className="flex items-center gap-1.5">
              {interactionMode === "inspect" ? (
                <>
                  <button
                    type="button"
                    onClick={navState.goPrev}
                    disabled={!navState.canPrev}
                    aria-label={t("history:somatogram.chart.previousPoint", { defaultValue: "Previous measurement" })}
                    title={t("history:somatogram.chart.previousPoint", { defaultValue: "Previous measurement" })}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border glass-slate text-foreground transition-colors hover:glass-slate disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={navState.goNext}
                    disabled={!navState.canNext}
                    aria-label={t("history:somatogram.chart.nextPoint", { defaultValue: "Next measurement" })}
                    title={t("history:somatogram.chart.nextPoint", { defaultValue: "Next measurement" })}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border glass-slate text-foreground transition-colors hover:glass-slate disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              ) : null}
              <div
                role="radiogroup"
                aria-label={t("history:somatogram.chart.interactionMode", { defaultValue: "Chart interaction mode" })}
                className="inline-flex h-9 shrink-0 items-center rounded-full border border-border glass-slate p-0.5"
              >
                {(
                  [
                    { m: "pan", Icon: Hand, label: t("history:somatogram.chart.modePan", { defaultValue: "Pan / Zoom" }) },
                    { m: "inspect", Icon: Crosshair, label: t("history:somatogram.chart.modeInspect", { defaultValue: "Inspect" }) },
                  ] as const
                ).map(({ m, Icon, label }) => {
                  const active = interactionMode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={label}
                      title={label}
                      onClick={() => setInteractionMode(m)}
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-full transition-colors",
                        active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted/40",
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : undefined
        }
      />


      {status === "loading" && (
        <div className="rounded-2xl border border-border glass-slate p-6 text-sm text-muted-foreground shadow-sm">
          {t("history:somatogram.loading", { defaultValue: "Loading growth data…" })}
        </div>
      )}

      {status === "error" && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
          {error ?? t("history:somatogram.error", { defaultValue: "Failed to load." })}
        </div>
      )}

      {status === "idle" && data && (
        <>
          {!data.dateOfBirth ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              {t("history:somatogram.missingDob", {
                defaultValue:
                  "Set the child's date of birth in the profile to plot age-relative percentiles.",
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-border glass-slate p-3 shadow-sm sm:p-4">
              {/* Metric pill row — moved here from the page header so the
                  shared shell stays identical across timeline & somatogram. */}
              <div className="mb-3 flex items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label={t("history:somatogram.metricLabel", { defaultValue: "Metric" })}
                  className="inline-flex h-8 items-center rounded-full border border-border glass-slate p-0.5 text-sm font-medium"
                >
                  {(["weight", "height"] as const).map((m) => (
                    <button
                      key={m}
                      role="tab"
                      type="button"
                      aria-selected={metric === m}
                      onClick={() => setMetric(m)}
                      className={cn(
                        "rounded-full px-3 py-1 transition-colors",
                        metric === m
                          ? "bg-foreground text-background"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t(`history:somatogram.metric.${m}`, {
                        defaultValue: m === "weight" ? "Gewicht" : "Größe",
                      })}
                    </button>
                  ))}
                </div>
              </div>

              {data.points.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("history:somatogram.noObservations", {
                    defaultValue:
                      "No weight/height observations yet — log one to see {{childNamePossessive}} curve.",
                  })}
                </p>
              ) : (
                <SomatogramChart
                  metric={metric}
                  sex={data.sex}
                  childName={data.childName}
                  dateOfBirth={data.dateOfBirth}
                  observations={data.points}
                  interactionMode={interactionMode}
                  onInteractionModeChange={setInteractionMode}
                  onNavStateChange={setNavState}
                  vacationBands={vacationBands}
                  lifeEvents={lifeEvents}
                />

              )}
            </div>
          )}

          {data.dateOfBirth ? (
            <PatternToolbar
              vacationsOn={vacationsOn}
              onToggleVacations={setVacationsOn}
              regionCode={regionCode}
              onRegionChange={setRegionCode}
              lifeEventsOn={lifeEventsOn}
              onToggleLifeEvents={setLifeEventsOn}
              onAddLifeEvent={() => setAddEventOpen(true)}
            />
          ) : null}
        </>
      )}

      <MedicalDisclaimer className="mt-4 px-0 pb-0 text-left" />

      <LifeEventDrawer
        open={addEventOpen}
        onOpenChange={setAddEventOpen}
        onCreated={() => lifeEventsQuery.refetch()}
      />

      <RemindersDrawer open={remindersOpen} onOpenChange={setRemindersOpen} />

      {/* Info panel — Vaul drawer per the project picker/panel rule. The full
          predictive banner stays on /admin/timeline. */}
      <Drawer open={infoOpen} onOpenChange={setInfoOpen}>
        <DrawerContent className="max-h-[88vh]">
          <DrawerHeader className="text-left">
            <DrawerTitle>{t("history:timeline.title")}</DrawerTitle>
          </DrawerHeader>
          <div className="px-4 pb-2">
            <GlassPanel className="p-4">
              <p className="text-base leading-relaxed text-slate-700">
                {t("history:timeline.headerSubtitle")}
              </p>
            </GlassPanel>
          </div>
          <DrawerFooter>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="flex min-h-11 items-center justify-center rounded-xl border border-border glass-slate px-4 text-base font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t("history:close", { defaultValue: "Close" })}
            </button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </section>
  );
}

/**
 * Difference in calendar months between two dates, with fractional days
 * folded back as 1/30.4375 of a month. Matches the chart's `ageInMonths`
 * convention so overlays line up with the X axis to the day.
 */
function monthsBetween(a: Date, b: Date): number {
  const years = b.getUTCFullYear() - a.getUTCFullYear();
  const months = b.getUTCMonth() - a.getUTCMonth();
  const days = b.getUTCDate() - a.getUTCDate();
  return years * 12 + months + days / 30.4375;
}
