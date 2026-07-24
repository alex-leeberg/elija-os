import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import { CalendarIcon, Loader2, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

import type { BuilderConcept } from "@/components/admin/BuilderBar";
import { CalendarDrawer } from "@/components/admin/CalendarDrawer";
import type { AvailableTag } from "@/components/admin/TagFilterBar";
import { UnifiedDayTimeline, type UnifiedDayTimelineHandle } from "@/components/admin/UnifiedDayTimeline";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { addDaysIso, getElijaTodayIso } from "@/lib/planner/today";
import { useAdminFamilyId } from "@/lib/sync/useAdminFamilyId";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { AdminSymbolMatrixContext } from "@/lib/symbols/useConceptImageMap";
import { PlanTabSkeleton } from "@/components/admin/skeletons/PlanTabSkeleton";
import { cn } from "@/lib/utils";
import { getAdminSymbols } from "@/server/adminSymbols.functions";
import { getPlannedDayFn, setPlannedDayTypeFn } from "@/server/plannerSync.functions";
import {
  aiFillGapsFn,
  applyTemplateHardOverwriteFn,
  ensureBackboneBeforeAiFn,
} from "@/server/dayPlanCore.functions";
import { listDayTemplatesWithItemsFn } from "@/server/plannerSync.functions";
import { ApplyTemplateDrawer } from "@/components/admin/ApplyTemplateDrawer";
import { DayTypePicker, type DayType } from "@/components/admin/DayTypePicker";
import { HibernationNotice } from "@/components/wallet/HibernationNotice";
import { useHibernationGuard } from "@/lib/wallet/useHibernationGuard";
import { Sparkles, Upload } from "lucide-react";

export const Route = createFileRoute("/admin/queue")({ component: AdminQueue });

type ConceptMeta = {
  tags: string[];
  defaultMinDurationSeconds: number;
  defaultEstimatedDurationMinutes?: number | null;
};
type AdminConcept = {
  id: string;
  conceptKey: string;
  label: string;
  tags: string[];
  defaultMinDurationSeconds: number;
  defaultEstimatedDurationMinutes?: number | null;
  priority?: number;
};
type AdminMatrixAsset = {
  conceptId: string;
  conceptKey: string;
  label: string;
  glyph: string;
  asset: { signedUrl: string | null } | null;
};

function buildConceptsFromAdminState(
  concepts: AdminConcept[],
  matrixAssets: AdminMatrixAsset[],
  tagUsage: Map<string, number>,
): BuilderConcept[] {
  const byKey = new Map(matrixAssets.map((m) => [m.conceptKey, m]));
  return concepts.map((c) => {
    const usage = (c.tags ?? []).reduce(
      (sum, t) => sum + (tagUsage.get(t) ?? 0),
      0,
    );
    const m = byKey.get(c.conceptKey);
    return {
      conceptId: c.conceptKey,
      label: c.label,
      glyph: m?.glyph ?? "□",
      imageUrl: m?.asset?.signedUrl ?? undefined,
      tags: c.tags ?? [],
      defaultMinDurationSeconds: c.defaultMinDurationSeconds ?? 0,
      defaultEstimatedDurationMinutes: c.defaultEstimatedDurationMinutes ?? null,
      priority: c.priority ?? 0,
      usageCount: usage,
    };
  });
}

type TabKey = "tomorrow" | "day2" | "custom";

function AdminQueue() {
  const { t } = useTranslation(["planner"]);
  const loadSymbols = useServerFn(getAdminSymbols);

  // Engine wiring (no legacy `regeneratePlannedDayFn` — purged Phase 8.2):
  const ensureBackbone = useServerFn(ensureBackboneBeforeAiFn);
  const aiFillGaps = useServerFn(aiFillGapsFn);
  const applyTemplate = useServerFn(applyTemplateHardOverwriteFn);
  const listTemplates = useServerFn(listDayTemplatesWithItemsFn);
  const setDayTypeFn = useServerFn(setPlannedDayTypeFn);
  const getDayFn = useServerFn(getPlannedDayFn);
  const [dayType, setDayType] = useState<DayType>("standard");
  const [dayTypeBusy, setDayTypeBusy] = useState(false);
  const [availableTags, setAvailableTags] = useState<AvailableTag[]>([]);
  const [adminConcepts, setAdminConcepts] = useState<AdminConcept[] | null>(null);
  const [adminMatrix, setAdminMatrix] = useState<AdminMatrixAsset[]>([]);
  const [conceptMeta, setConceptMeta] = useState<Map<string, ConceptMeta>>(new Map());
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; blocks: Array<unknown> }>>([]);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const timelineRef = useRef<UnifiedDayTimelineHandle>(null);

  const todayIso = useMemo(() => getElijaTodayIso(), []);
  const tomorrowIso = useMemo(() => addDaysIso(todayIso, 1), [todayIso]);
  const dayPlus2Iso = useMemo(() => addDaysIso(todayIso, 2), [todayIso]);

  const [tab, setTab] = useState<TabKey>("tomorrow");
  const [customDate, setCustomDate] = useState<Date | undefined>(undefined);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [fillBusy, setFillBusy] = useState(false);

  const customIso = customDate ? format(customDate, "yyyy-MM-dd") : undefined;
  const planDate =
    tab === "tomorrow" ? tomorrowIso : tab === "day2" ? dayPlus2Iso : (customIso ?? dayPlus2Iso);

  // Disallow today and earlier in the picker.
  const minSelectableDate = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 1);
    return d;
  }, []);

  const { familyId } = useAdminFamilyId();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const result = (await loadSymbols({ data: { accessToken } })) as {
          availableTags?: AvailableTag[];
          concepts?: AdminConcept[];
          matrixAssets?: AdminMatrixAsset[];
        };
        if (cancelled) return;
        setAvailableTags(result.availableTags ?? []);
        setAdminConcepts(result.concepts ?? []);
        setAdminMatrix(result.matrixAssets ?? []);
        const meta = new Map<string, ConceptMeta>();
        for (const c of result.concepts ?? []) {
          meta.set(c.conceptKey, {
            tags: c.tags ?? [],
            defaultMinDurationSeconds: c.defaultMinDurationSeconds ?? 0,
            defaultEstimatedDurationMinutes: c.defaultEstimatedDurationMinutes ?? null,
          });
        }
        setConceptMeta(meta);
      } catch {
        /* offline ok */
      }
    }
    void load();
    function onVis() {
      if (document.visibilityState === "visible") void load();
    }
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loadSymbols]);

  // Load the planned_day.day_type for the active planDate.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const r = (await getDayFn({ data: { accessToken, planDate } })) as
          | { day?: { day_type?: DayType | null } | null }
          | null;
        if (cancelled) return;
        setDayType(((r?.day?.day_type as DayType | undefined) ?? "standard"));
      } catch {
        if (!cancelled) setDayType("standard");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [planDate, getDayFn]);

  async function handleDayTypeChange(next: DayType) {
    if (next === dayType) return;
    const prev = dayType;
    setDayType(next);
    setDayTypeBusy(true);
    const tid = toast.loading(t("planner:queue.toast.switchingDayType"));
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      await setDayTypeFn({ data: { accessToken, planDate, dayType: next } });
      // Engine path: lay down the new day type's Standardtag if empty, then
      // run the strict gap-fill. Never destroys completed / calendar items.
      await ensureBackbone({ data: { accessToken, planDate } });
      await aiFillGaps({ data: { accessToken, planDate } });
      toast.success(t("planner:queue.toast.dayTypeUpdated"), { id: tid });
    } catch (err) {
      setDayType(prev);
      toast.error(err instanceof Error ? err.message : t("planner:queue.toast.updateFailed"), { id: tid });
    } finally {
      setDayTypeBusy(false);
    }
  }

  const builderConcepts: BuilderConcept[] = useMemo(() => {
    if (adminConcepts && adminConcepts.length > 0) {
      const tagUsage = new Map<string, number>();
      for (const t of availableTags) tagUsage.set(t.tag, t.usageCount);
      return buildConceptsFromAdminState(adminConcepts, adminMatrix, tagUsage);
    }
    // Wave 2 — offline-snapshot fallback removed; live cloud is the source.
    return [];
  }, [adminConcepts, adminMatrix, availableTags]);


  // Load day templates for the "Apply template" dialog.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const result = (await listTemplates({ data: { accessToken } })) as Array<{
          id: string;
          name: string;
          blocks: Array<unknown>;
        }>;
        if (!cancelled) setTemplates(result ?? []);
      } catch {
        /* non-fatal */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [listTemplates]);

  const handleApplyTemplate = useCallback(
    async (templateId: string, templateName: string) => {
      const tid = toast.loading(t("planner:queue.toast.applyingTemplate", { name: templateName }));
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("admin-auth-required");
        const r = (await applyTemplate({
          data: { accessToken, planDate, templateId },
        })) as { preservedCount: number; insertedCount: number };
        // Refresh the timeline BEFORE resolving so the drawer only closes once
        // the new items are actually on screen.
        await timelineRef.current?.refresh();
        toast.success(
          t("planner:queue.toast.templateApplied", {
            preserved: r.preservedCount,
            inserted: r.insertedCount,
          }),
          { id: tid },
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t("planner:queue.toast.updateFailed"), { id: tid });
        throw err;
      }
    },
    [applyTemplate, planDate, t],
  );

  const hibernation = useHibernationGuard();

  async function handleFillGaps() {
    if (!customIso) return;
    setFillBusy(true);
    const tid = toast.loading(t("planner:queue.toast.fillingDay"));
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      // Engine path: backbone-if-empty + strict INSERT-only AI gap fill.
      // The AI call runs through `useHibernationGuard.run(...)` so an
      // empty wallet flips the Winterschlaf state instead of firing an
      // error toast. Non-hibernation failures still surface normally.
      await ensureBackbone({ data: { accessToken, planDate: customIso } });
      const r = (await hibernation.run(() =>
        aiFillGaps({ data: { accessToken, planDate: customIso } }),
      )) as {
        rejectedUnknownConceptCount?: number;
        unknownConceptKeys?: string[];
      } | null;
      if (r === null) {
        // Bear is hibernating — dismiss the loading toast; the notice
        // above the timeline explains what to do next.
        toast.dismiss(tid);
        return;
      }
      toast.success(t("planner:queue.toast.dayFilled"), { id: tid });
      const unknown = r.rejectedUnknownConceptCount ?? 0;
      if (unknown > 0) {
        toast.warning(
          t("planner:queue.toast.aiUnknownConcepts", {
            count: unknown,
            keys: (r.unknownConceptKeys ?? []).join(", "),
          }),
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("planner:queue.toast.fillFailed"), { id: tid });
    } finally {
      setFillBusy(false);
    }
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: "tomorrow", label: t("planner:queue.tabs.tomorrow") },
    { key: "day2", label: t("planner:queue.tabs.day2") },
  ];

  // Anti-FOES: hold the skeleton until the symbols fetch resolves so we
  // never flash the empty timeline / empty builder during first paint.
  if (adminConcepts === null) {
    return <PlanTabSkeleton />;
  }

  return (
    <AdminSymbolMatrixContext.Provider value={adminMatrix}>
      <section className="space-y-4">
        <div className="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-2xl font-semibold tracking-tight">{t("planner:queue.title")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("planner:queue.subtitle")}
              </p>
            </div>
            <div className="inline-flex items-center rounded-full border border-border bg-background p-1">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-medium transition",
                    tab === t.key
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                </button>
              ))}
              <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setTab("custom")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition",
                      tab === "custom"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    aria-label={t("planner:queue.pickCustomDate")}
                  >
                    {tab === "custom" && customDate ? (
                      <>
                        <CalendarIcon className="h-3 w-3" />
                        {format(customDate, "MMM d")}
                      </>
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={customDate}
                    onSelect={(d) => {
                      if (!d) return;
                      setCustomDate(d);
                      setTab("custom");
                      setPickerOpen(false);
                    }}
                    disabled={(d) => d < minSelectableDate}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{planDate}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTemplateDialogOpen(true)}
                disabled={templates.length === 0}
              >
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                {t("planner:queue.applyTemplate")}
                <span className="ml-1 text-xs text-muted-foreground">({templates.length})</span>
              </Button>
              {tab === "custom" && customIso ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleFillGaps()}
                  disabled={fillBusy}
                >
                  {fillBusy ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {t("planner:queue.fillGaps")}
                </Button>
              ) : null}
            </div>
          </div>
          <ApplyTemplateDrawer
            templates={templates}
            open={templateDialogOpen}
            onOpenChange={setTemplateDialogOpen}
            onApply={handleApplyTemplate}
          />
          <div className="mt-3">
            <DayTypePicker
              value={dayType}
              onChange={(next) => void handleDayTypeChange(next)}
              size="sm"
              disabled={dayTypeBusy}
            />
          </div>
        </div>

        {hibernation.isHibernating ? (
          <HibernationNotice
            bearName={hibernation.bearName}
            onWake={hibernation.clear}
          />
        ) : null}

        <CalendarDrawer planDate={planDate} />

        <UnifiedDayTimeline
          ref={timelineRef}
          planDate={planDate}
          theme="default"
          mode="plan"
          concepts={builderConcepts}
          availableTags={availableTags}
          autoBootstrap={false}
          familyId={familyId}
        />
      </section>
    </AdminSymbolMatrixContext.Provider>
  );
}
