import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { format, parseISO } from "date-fns";
import { CalendarIcon, ChevronLeft, Loader2, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useContext } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { effectiveEnergyDelta } from "@elija-os/core/energy/impactScale";

import { PLAN_INTENT_KEY } from "@/components/energy/PlanSplitHero";

import type { BuilderConcept } from "@/components/admin/BuilderBar";
import { CalendarDrawer } from "@/components/admin/CalendarDrawer";
import { dateLocaleFor } from "@/lib/i18n/dateLocale";
import type { AvailableTag } from "@/components/admin/TagFilterBar";
import { UnifiedDayTimeline, type UnifiedDayTimelineHandle } from "@/components/admin/UnifiedDayTimeline";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

import { addDaysIso } from "@/lib/planner/today";
import { useElijaDayKey } from "@/lib/planner/useElijaDayKey";
import { useAdminFamilyId } from "@/lib/sync/useAdminFamilyId";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { AdminSymbolMatrixContext } from "@/lib/symbols/useConceptImageMap";
import { DayPlanSkeleton } from "@/components/admin/plan/skeletons/PlanMirrorSkeletons";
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

export const Route = createFileRoute("/admin/plan/day")({ component: AdminQueue });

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
  energyImpact?: "charge" | "drain" | "neutral" | null;
  cognitiveLoadInt?: 1 | 2 | 3 | null;
  energyDelta?: number | null;
};
type AdminMatrixAsset = {
  conceptId: string;
  conceptKey: string;
  label: string;
  glyph: string;
  asset: { signedUrl: string | null } | null;
  fallbackSignedUrl?: string | null;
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
      imageUrl: m?.asset?.signedUrl ?? m?.fallbackSignedUrl ?? undefined,
      tags: c.tags ?? [],
      defaultMinDurationSeconds: c.defaultMinDurationSeconds ?? 0,
      defaultEstimatedDurationMinutes: c.defaultEstimatedDurationMinutes ?? null,
      energyDelta: effectiveEnergyDelta({
        energyDelta: c.energyDelta ?? null,
        energyImpact: c.energyImpact ?? null,
        cognitiveLoad: c.cognitiveLoadInt ?? null,
      }),
      priority: c.priority ?? 0,
      usageCount: usage,
    };
  });
}

type TabKey = "tomorrow" | "day2" | "custom";

/** Plan-horizon tone: tomorrow = landing mid blue, the day after = pastel, later = ice. */
export type PlanDayTone = "tomorrow" | "day2" | "later";

/**
 * The day planner. Reachable as its own route (deep links, back button) and
 * embedded in the Plan tab's fullscreen overlay — `embedded` only drops the
 * in-page back link, because the overlay already owns an X. With `fixedDate`
 * the overlay shows exactly one day: no tabs, no page header (the overlay
 * header names the day), coloured by its place on the horizon (`tone`).
 */
export function AdminQueue({
  embedded = false,
  fixedDate,
  tone,
}: { embedded?: boolean; fixedDate?: string; tone?: PlanDayTone } = {}) {
  const { t, i18n } = useTranslation(["planner"]);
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
  // Keep the already-loaded global pictures until our own matrix arrives.
  const inheritedMatrix = useContext(AdminSymbolMatrixContext);
  const [conceptMeta, setConceptMeta] = useState<Map<string, ConceptMeta>>(new Map());
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; blocks: Array<unknown> }>>([]);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const timelineRef = useRef<UnifiedDayTimelineHandle>(null);

  // Ticking day key: an app left open across the 03:00 Berlin rollover must
  // re-target "tomorrow" instead of planning the day that just started.
  const todayIso = useElijaDayKey();
  const tomorrowIso = useMemo(() => addDaysIso(todayIso, 1), [todayIso]);
  const dayPlus2Iso = useMemo(() => addDaysIso(todayIso, 2), [todayIso]);

  const [tab, setTab] = useState<TabKey>("tomorrow");
  const [customDate, setCustomDate] = useState<Date | undefined>(undefined);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [fillBusy, setFillBusy] = useState(false);

  const customIso = fixedDate
    ? fixedDate > dayPlus2Iso
      ? fixedDate
      : undefined
    : customDate
      ? format(customDate, "yyyy-MM-dd")
      : undefined;
  const planDate =
    fixedDate ?? (tab === "tomorrow" ? tomorrowIso : tab === "day2" ? dayPlus2Iso : (customIso ?? dayPlus2Iso));
  const showFill = fixedDate ? Boolean(customIso) : tab === "custom" && Boolean(customIso);

  // Disallow today and earlier in the picker.
  const minSelectableDate = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 1);
    return d;
  }, []);

  const { familyId, sharedCalendarAvailable } = useAdminFamilyId();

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
        const raw = err instanceof Error ? err.message : "";
        const message = raw.startsWith("template-empty")
          ? t("planner:queue.toast.templateEmpty")
          : raw || t("planner:queue.toast.updateFailed");
        toast.error(message, { id: tid });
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

  // Plan-intent handoff: the Plan tab's "Let the Bear plan" half stores an
  // intent before navigating here. Consume it once and run the same
  // backbone + AI gap-fill sequence the manual button triggers.
  const intentConsumed = useRef(false);
  useEffect(() => {
    if (intentConsumed.current || !customIso) return;
    let intent: string | null = null;
    try {
      intent = window.sessionStorage.getItem(PLAN_INTENT_KEY);
      if (intent) window.sessionStorage.removeItem(PLAN_INTENT_KEY);
    } catch {
      return;
    }
    if (intent !== "ai") return;
    intentConsumed.current = true;
    void handleFillGaps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customIso]);


  const tabs: { key: TabKey; label: string }[] = [
    { key: "tomorrow", label: t("planner:queue.tabs.tomorrow") },
    { key: "day2", label: t("planner:queue.tabs.day2") },
  ];

  // Anti-FOES: hold the skeleton until the symbols fetch resolves so we
  // never flash the empty timeline / empty builder during first paint.
  if (adminConcepts === null) {
    return <DayPlanSkeleton />;
  }

  return (
    <AdminSymbolMatrixContext.Provider value={adminMatrix.length > 0 ? adminMatrix : inheritedMatrix}>
      <section className="space-y-4">
        {/* Compact Apple-style header on the app surface — no header card.
            Feature parity: the Morgen / Tag +2 selector, the free date picker
            (now a drawer), the template apply action and the AI gap fill all
            stay exactly where the user can reach them. */}
        {fixedDate ? null : <header className="px-1 pt-1">
          {embedded ? null : (
            <Link
              to="/admin/plan"
              className="-ml-1 inline-flex items-center gap-1 text-sm font-semibold text-bright"
            >
              <ChevronLeft className="h-4 w-4" />
              {t("nav:plan")}
            </Link>
          )}
          <h1 className="mt-1 text-[28px] font-bold tracking-tight text-foreground">

            {t("planner:queue.title")}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {format(parseISO(planDate), "EEEE, d. MMMM", {
              locale: dateLocaleFor(i18n.language),
            })}
          </p>
        </header>}

        <div className="flex flex-wrap items-center gap-2 px-1">
          {fixedDate ? null : <div className="inline-flex items-center rounded-full bg-muted/70 p-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
                  tab === t.key
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setTab("custom");
                setPickerOpen(true);
              }}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
                tab === "custom"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
              aria-label={t("planner:queue.pickCustomDate")}
            >
              {tab === "custom" && customDate ? (
                <>
                  <CalendarIcon className="h-3 w-3" />
                  {format(customDate, "MMM d", { locale: dateLocaleFor(i18n.language) })}
                </>
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
            </button>
          </div>}

          <Button
            size="sm"
            variant="bright"
            className="rounded-full"
            onClick={() => setTemplateDialogOpen(true)}
            disabled={templates.length === 0}
          >
            <Upload className="mr-1.5 h-3.5 w-3.5" />
            {t("planner:queue.applyTemplate")}
            <span className="ml-1 text-sm opacity-80">({templates.length})</span>
          </Button>

          {showFill ? (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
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

        {/* Mobile-first rule: every picker lives in a drawer, never a popover. */}
        <Drawer open={pickerOpen} onOpenChange={setPickerOpen}>
          <DrawerContent className="bg-card text-card-foreground">
            <DrawerHeader className="text-left">
              <DrawerTitle>{t("planner:queue.pickCustomDate")}</DrawerTitle>
            </DrawerHeader>
            <div className="flex justify-center pb-[max(1.5rem,env(safe-area-inset-bottom))]">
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
            </div>
          </DrawerContent>
        </Drawer>

        <ApplyTemplateDrawer
          templates={templates}
          open={templateDialogOpen}
          onOpenChange={setTemplateDialogOpen}
          onApply={handleApplyTemplate}
        />

        <div className="px-1">
          <DayTypePicker
            value={dayType}
            onChange={(next) => void handleDayTypeChange(next)}
            size="sm"
            disabled={dayTypeBusy}
          />
        </div>


        {hibernation.isHibernating ? (
          <HibernationNotice
            bearName={hibernation.bearName}
            onWake={hibernation.clear}
          />
        ) : null}

        {sharedCalendarAvailable ? <CalendarDrawer planDate={planDate} /> : null}

        <UnifiedDayTimeline
          ref={timelineRef}
          planDate={planDate}
          theme={tone === "tomorrow" ? "blue" : "default"}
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
