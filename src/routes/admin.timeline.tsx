/**
 * Phase 8.1 + 8.2 — The Life Timeline / "The Mind".
 *
 * Macro: heatmap rows (1 row = 1 day) shaded by a selectable metric.
 * Micro: Trello-style daily drawer with horizontally scroll-snapped columns
 *        on mobile, full side-by-side flex on desktop.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import {
  AlarmClock,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CalendarDays,
  Calendar as CalendarIcon,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  Info,
  LineChart as LineChartIcon,
  List as ListIcon,
  ListTodo,
  PenLine,
  FileText,
  Heart,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
  Utensils,
  Activity as ActivityIcon,
  CheckCircle2,
  ImageOff,
  Stethoscope,
  Check,
  Pill as PillIcon,
} from "lucide-react";

import { RemindersDrawer } from "@/components/admin/RemindersDrawer";

import { supabase } from "@/integrations/supabase/client";
import {
  archiveTimelineCardFn,
  getTimelineDayFn,
  listTimelineDaysFn,
} from "@/server/lifeTimeline.functions";
import { dispatchOpenDocument, DOC_CLOSED_EVENT } from "@/components/admin/medical/MedicalDocumentDrawerProvider";
import { computeMeltdownRiskFn } from "@/server/memory.functions";

import {
  getAdminDailyLogbook,
  saveAdminDailyLogbook,
  getAdminNutritionLogger,
  saveAdminNutritionLogger,
} from "@/server/adminDaily.functions";
import { cn } from "@/lib/utils";
import { isWeekend } from "@/lib/time/isWeekend";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { SuggestedActivityQueueSection } from "@/components/admin/SuggestedActivityQueueSection";
import {
  AllAtOnceDrawer,
  EnterDailyDataButton,
  LogbookEntriesPanel,
  NutritionEntriesPanel,
  useDailyEntries,
} from "@/components/admin/daily/DailyEntriesPanel";
import { HealthLoggingDrawer } from "@/components/admin/daily/HealthLoggingDrawer";
import { MedicationCreateDrawer } from "@/components/admin/MedicationCreateDrawer";
import { TimelineCalendarView } from "@/components/admin/TimelineCalendarView";
import { TimelineTagBar } from "@/components/admin/TimelineTagBar";
import {
  allowedColumnsForDate,
  isFutureDay as isFutureDayPolicy,
} from "@/lib/timeline/futureDayPolicy";
import {
  filterMatchedIsoSet,
  type FilterableDay,
} from "@/lib/timeline/filterDays";
import {
  parseConditions,
  serializeCondition,
  type ActiveCondition,
} from "@/lib/timeline/tagRegistry";
import {
  TimelineSelectionProvider,
  useTimelineSelection,
} from "@/lib/timeline/timelineSelection";
import { useLongPress } from "@/hooks/useLongPress";
import { BulkEditDrawer } from "@/components/admin/BulkEditDrawer";
import { TimelineExportMenu } from "@/components/admin/TimelineExportMenu";
import {
  buildTagBar,
  type DbMetric,
  type TagDef,
} from "@/lib/timeline/tagRegistry";
import { useQuery } from "@tanstack/react-query";
import { listFilterableMetricsFn } from "@/server/customMetrics.functions";
import {
  buildMetricHeatmap,
  type HeatmapEntry,
} from "@/lib/timeline/metricHeatmap";
import {
  buildRowChips,
  type RowChipDef,
  type RowChipTagDef,
} from "@/lib/timeline/filterRowChips";
import { TimelineShellHeader } from "@/components/admin/timeline/TimelineShellHeader";
import { TimeRangePresetBar } from "@/components/admin/timeline/TimeRangePresetBar";
import { presetToDateRange } from "@/lib/timeline/presetToDateRange";
import type { SomatogramPresetKey } from "@/lib/medical/kiggs/presetZoom";
import { now as berlinNow } from "@/lib/time/berlinNow";
import { TimelineSyncBadge } from "@/components/admin/timeline/TimelineSyncBadge";
import { LifeTimelineSkeleton } from "@/components/admin/skeletons/LifeTimelineSkeleton";
import { formatProvenance } from "@/lib/medical/provenanceLabel";





const timelineSearchSchema = z.object({
  view: fallback(z.enum(["timeline", "calendar"]), "timeline").default("timeline"),
  tags: fallback(z.array(z.string()), []).default([]),
  cond: fallback(z.array(z.string()), []).default([]),
});

export const Route = createFileRoute("/admin/timeline")({
  validateSearch: zodValidator(timelineSearchSchema),
  head: () => ({
    meta: [
      { title: "Life Timeline — ElijaOS Admin" },
      {
        name: "description",
        content:
          "100-year scalable visual memory: heatmap of every day, with documents, logbook, nutrition, health, and the visual plan.",
      },
    ],
  }),
  component: AdminTimelineRoute,
});

function AdminTimelineRoute() {
  return (
    <TimelineSelectionProvider>
      <AdminTimeline />
    </TimelineSelectionProvider>
  );
}

/* ============================================================ */
/* Types mirrored from server                                    */
/* ============================================================ */

type Badge = {
  id: string;
  kind: string;
  icon: string | null;
  color: string | null;
  label: string | null;
};

type DayRow = {
  dayDate: string;
  moodAvg: number | null;
  sleepAvg: number | null;
  eventCount: number;
  documentCount: number;
  logbookCount: number;
  nutritionCount: number;
  plannerCount: number;
  healthCount: number;
  hasClinic: boolean;
  hasHoliday: boolean;
  hasDocument: boolean;
  hasMeltdown: boolean;
  dominantTags: string[];
  summary: string | null;
  badges: Badge[];
  isFuture: boolean;
  pendingTodoCount: number;
  resolvedTodoCount: number;
  linkedDocumentIds: string[];
  hasMedical: boolean;
  eventSummary: string | null;
  futureAppointmentTitles: string[];
  futureAppointmentCount: number;
  /** Tier B — per-day averages for operator-capable promoted metrics. */
  metricAverages: Record<string, number>;
  /** Tier C — metric keys with at least one observation that day. */
  metricPresence: string[];
  /** Tier B — raw samples per metric key, ordered by observedAt ASC. */
  metricSamples: Record<
    string,
    Array<{
      id: string;
      observedAt: string;
      valueNumeric: number;
      unit: string | null;
      source?: string | null;
      originLabel?: string | null;
    }>
  >;
};

type Metric = {
  key: string;
  label: string;
  scaleMin: number;
  scaleMax: number;
  colorway: string;
  isDefault: boolean;
};

type CardKind = "document" | "logbook" | "nutrition" | "health" | "medication" | "plan";

type Card = {
  id: string;
  kind: CardKind;
  title: string;
  subtitle: string | null;
  body: string | null;
  occurredAt: string | null;
  isArchived: boolean;
  metadata: Record<string, string | number | boolean | null | string[]>;
  symbolUrl?: string | null;
  symbolAlt?: string | null;
};

type Column = { kind: CardKind; label: string; cards: Card[] };

const COLUMN_ICON: Record<CardKind, typeof FileText> = {
  document: FileText,
  logbook: ActivityIcon,
  nutrition: Utensils,
  health: Heart,
  medication: PillIcon,
  plan: CheckCircle2,
};

/* ============================================================ */

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function AdminTimeline() {
  const { t, i18n } = useTranslation(["history", "common"]);
  const { view, tags: activeTags, cond: rawConditions } = Route.useSearch();
  const navigate = useNavigate({ from: "/admin/timeline" });
  const listFn = useServerFn(listTimelineDaysFn);
  const conditions = useMemo(() => parseConditions(rawConditions), [rawConditions]);
  const [days, setDays] = useState<DayRow[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [metricKey, setMetricKey] = useState<string>("mood");
  // Phase 3B — surface the family backfill threshold so timeline chips can
  // render the "📦 Backfill" pill on OCR rows older than N months.
  const [backfillThresholdMonths, setBackfillThresholdMonths] = useState<number>(6);
  const [status, setStatus] = useState<"loading" | "idle" | "error" | "empty">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);
  const [showEmpty, setShowEmpty] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [globalAddDate, setGlobalAddDate] = useState<string | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [newDayPickerOpen, setNewDayPickerOpen] = useState(false);
  const [newDayDraft, setNewDayDraft] = useState<Date | undefined>(undefined);
  const [bulkOpen, setBulkOpen] = useState(false);
  // Phase polish — cache day_index per visible calendar month so navigating
  // to e.g. 2019 in the dropdown immediately renders dots/rings/matches.
  const [monthCache, setMonthCache] = useState<Record<string, DayRow[]>>({});
  const monthInflight = useRef<Set<string>>(new Set());
  const selection = useTimelineSelection();
  const [infoOpen, setInfoOpen] = useState(false);
  // Phase 1.4 — Sync indicator state (lifted so badge + drawer share signal).
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  // Unified time-range preset (1w / 1m / 1q / 1y / 3y / all). Only visible
  // when a single numeric metric filter is active; drives `fromDate` on the
  // server query so heatmap min/max scales to the chosen window.
  const [metricRange, setMetricRange] = useState<SomatogramPresetKey>("1y");

  // Lift meltdown risk so the header glow + the InfoDrawer banner share one signal.
  const riskFn = useServerFn(computeMeltdownRiskFn);
  const riskQuery = useQuery({
    queryKey: ["timeline-risk-signal"],
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) return null;
      try {
        return (await riskFn({ data: { accessToken } })) as RiskSignal;
      } catch {
        return null;
      }
    },
    staleTime: 5 * 60 * 1000,
  });
  const riskBand: RiskBand | null = riskQuery.data?.band ?? null;
  const riskGlow =
    riskBand === "high"
      ? "ring-2 ring-destructive/70 shadow-[0_0_14px_rgba(220,38,38,0.55)]"
      : riskBand === "elevated"
        ? "ring-2 ring-orange-500/60 shadow-[0_0_12px_rgba(249,115,22,0.45)]"
        : riskBand === "moderate"
          ? "ring-1 ring-amber-400/60 shadow-[0_0_10px_rgba(245,158,11,0.35)]"
          : "";

  async function load(
    metric?: string,
    metricFilterMode?: boolean,
    fromDate?: string | null,
  ) {
    try {
      setStatus("loading");
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      const result = await listFn({
        data: {
          accessToken,
          metricKey: metric ?? metricKey,
          ...(metricFilterMode ? { metricFilterMode: true } : {}),
          ...(fromDate ? { fromDate } : {}),
        },
      });
      setDays(result.days);
      setMetrics(result.metrics);
      setMetricKey(result.selectedMetric);
      if (typeof result.backfillThresholdMonths === "number") {
        setBackfillThresholdMonths(result.backfillThresholdMonths);
      }
      setStatus(result.days.length === 0 ? "empty" : "idle");
      setError(null);
      setLastSyncAt(Date.now());
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "timeline-load-failed");
    }
  }

  /** Fetch day_index for the given month and merge it into `monthCache`. */
  async function loadMonth(monthStart: Date) {
    const y = monthStart.getFullYear();
    const m = String(monthStart.getMonth() + 1).padStart(2, "0");
    const key = `${y}-${m}`;
    if (monthCache[key] || monthInflight.current.has(key)) return;
    monthInflight.current.add(key);
    try {
      const fromDate = `${key}-01`;
      const lastDay = new Date(y, monthStart.getMonth() + 1, 0).getDate();
      const toDate = `${key}-${String(lastDay).padStart(2, "0")}`;
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) return;
      const result = await listFn({
        data: { accessToken, metricKey, fromDate, toDate, includeEmptyDays: true },
      });
      setMonthCache((prev) => ({ ...prev, [key]: result.days }));
    } catch (err) {
      console.warn("[timeline] loadMonth failed", key, err);
    } finally {
      monthInflight.current.delete(key);
    }
  }


  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Phase 4: when the MedicalDocumentDrawer closes, the user may have
  // resolved a To-Do (uploaded a file). Reload to morph todo → document
  // and refresh the pending/resolved badges on the timeline rows.
  useEffect(() => {
    const handler = () => { void load(); };
    window.addEventListener(DOC_CLOSED_EVENT, handler);
    return () => window.removeEventListener(DOC_CLOSED_EVENT, handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeMetric =
    metrics.find((m) => m.key === metricKey) ?? metrics[0] ?? null;

  // Bucket consecutive empty days for the "4 quiet days" collapse.
  // Always inject an ephemeral "Today" row if missing, so the user has an
  // entry point to start logging even when "Show empty days" is off.
  const rendered = useMemo(
    () => bucketDays(withForcedToday(days, todayIso()), showEmpty, todayIso()),
    [days, showEmpty],
  );

  // Phase polish — merge cached month data with the main `days` for the
  // calendar so navigating to e.g. 2019 still renders dots/rings/matches.
  const calendarDays = useMemo(() => {
    const byIso = new Map<string, DayRow>();
    for (const d of days) byIso.set(d.dayDate, d);
    for (const monthRows of Object.values(monthCache)) {
      for (const d of monthRows) if (!byIso.has(d.dayDate)) byIso.set(d.dayDate, d);
    }
    return Array.from(byIso.values());
  }, [days, monthCache]);

  // Year anchors
  const years = useMemo(() => {
    const set = new Set<number>();
    for (const d of days) set.add(Number(d.dayDate.slice(0, 4)));
    return Array.from(set).sort((a, b) => b - a);
  }, [days]);

  // Phase 3 — Tag filter (URL-driven).
  const conceptTags = useMemo(() => {
    const set = new Set<string>();
    for (const d of days) for (const tag of d.dominantTags) set.add(tag);
    return Array.from(set).sort();
  }, [days]);

  const matchedIso = useMemo(
    () => filterMatchedIsoSet(days as FilterableDay[], activeTags, conditions),
    [days, activeTags, conditions],
  );
  const isFiltering = activeTags.length > 0 || conditions.length > 0;

  /* Exclusive filter chips on each row need a tag-def lookup matching the
   * one inside TimelineTagBar. Fetch the same dbMetrics query (cached) so
   * Tier C custom metrics resolve as well. */
  const metricsListFn = useServerFn(listFilterableMetricsFn);
  const filterableMetricsQuery = useQuery({
    queryKey: ["filterable-metrics"],
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) return { ok: true as const, metrics: [] };
      return metricsListFn({ data: { accessToken } });
    },
    staleTime: 60_000,
  });
  const dbMetrics: DbMetric[] = useMemo(
    () =>
      (filterableMetricsQuery.data?.metrics ?? []).map((m) => ({
        key: m.key,
        label: m.label,
        category: m.category,
        unit: m.unit,
      })),
    [filterableMetricsQuery.data],
  );
  const tagDefs: TagDef[] = useMemo(
    () => buildTagBar({ conceptTags, dbMetrics }),
    [conceptTags, dbMetrics],
  );
  const tagDefLookup: ReadonlyMap<string, RowChipTagDef> = useMemo(() => {
    const m = new Map<string, RowChipTagDef>();
    for (const t of tagDefs) {
      m.set(t.id, {
        label: t.label,
        kind: t.kind,
        unit: t.unit ?? null,
        step: t.step,
      });
    }
    return m;
  }, [tagDefs]);

  const activeFilterIds = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const id of activeTags) {
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    for (const c of conditions) {
      if (!seen.has(c.tagId)) {
        seen.add(c.tagId);
        out.push(c.tagId);
      }
    }
    return out;
  }, [activeTags, conditions]);

  /* Single-metric yellow heatmap: triggers when exactly ONE numeric filter
   * is active and no concept/boolean filters are. */
  const singleNumericMetric = useMemo(() => {
    if (activeFilterIds.length !== 1) return null;
    const id = activeFilterIds[0];
    const def = tagDefLookup.get(id);
    return def?.kind === "numeric" ? id : null;
  }, [activeFilterIds, tagDefLookup]);

  const metricHeatmap = useMemo(() => {
    if (!singleNumericMetric) return null;
    const { fromIso } = presetToDateRange(metricRange, berlinNow());
    if (singleNumericMetric === "mood" || singleNumericMetric === "sleep") {
      const synth = days.map((d) => ({
        dayDate: d.dayDate,
        metricAverages: {
          [singleNumericMetric]:
            singleNumericMetric === "mood"
              ? (d.moodAvg ?? Number.NaN)
              : (d.sleepAvg ?? Number.NaN),
        },
      }));
      return buildMetricHeatmap(synth, singleNumericMetric, { fromDayDate: fromIso });
    }
    return buildMetricHeatmap(days, singleNumericMetric, { fromDayDate: fromIso });
  }, [days, singleNumericMetric, metricRange]);

  /* Unified time-range controls — when a single numeric metric filter is
   * active, refetch with `fromDate` derived from `metricRange` so the
   * heatmap min/max scales to the user-chosen window (1w … all). For
   * mood/sleep the day_index already spans the full window, so we only
   * need the fromDate plumbing (no metricFilterMode bypass required). */
  useEffect(() => {
    if (!singleNumericMetric) return;
    const { fromIso } = presetToDateRange(metricRange, berlinNow());
    const isMoodSleep =
      singleNumericMetric === "mood" || singleNumericMetric === "sleep";
    void load(singleNumericMetric, !isMoodSleep, fromIso);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [singleNumericMetric, metricRange]);

  // Reset metric range to the default whenever the metric filter clears, so
  // the next time the user filters by a numeric metric they get the
  // canonical 1y window instead of a stale selection.
  useEffect(() => {
    if (!singleNumericMetric) setMetricRange("1y");
  }, [singleNumericMetric]);


  function setActiveTags(next: string[]) {
    void navigate({
      search: (prev: { view: "timeline" | "calendar"; tags: string[]; cond: string[] }) => ({
        ...prev,
        tags: next,
      }),
      replace: true,
    });
  }
  function setConditions(next: ActiveCondition[]) {
    void navigate({
      search: (prev: { view: "timeline" | "calendar"; tags: string[]; cond: string[] }) => ({
        ...prev,
        cond: next.map(serializeCondition),
      }),
      replace: true,
    });
  }

  return (
    <section className="flex flex-1 flex-col gap-5 pb-12 min-w-0 max-w-full">
      <TimelineShellHeader
        activeView={view}
        riskBand={riskBand}
        syncSlot={
          <TimelineSyncBadge
            lastSyncAt={lastSyncAt}
            isSyncing={status === "loading"}
            onForceRefresh={async () => {
              await load();
            }}
          />

        }
        onOpenInfo={() => setInfoOpen(true)}
        onOpenReminders={() => setRemindersOpen(true)}
        showEmptyToggle={
          view === "timeline"
            ? { value: showEmpty, onToggle: () => setShowEmpty((v) => !v) }
            : undefined
        }
        onCreateDay={() => {
          setNewDayDraft(new Date());
          setNewDayPickerOpen(true);
        }}
        exportSlot={
          <TimelineExportMenu
            days={days}
            selectedDates={Array.from(selection.selected)}
            matchedDates={Array.from(matchedIso)}
            isFiltering={isFiltering}
            familyDisplayName={t("history:timeline.export.familyLabel", {
              defaultValue: "Family Timeline",
            })}
            filterSummary={
              isFiltering
                ? [
                    activeTags.length > 0
                      ? `tags: ${activeTags.join(", ")}`
                      : null,
                    conditions.length > 0
                      ? `conditions: ${conditions
                          .map((c) => `${c.tagId}${c.op}${c.value}`)
                          .join(", ")}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : null
            }
          />
        }
      />


      <TimelineInfoDrawer
        open={infoOpen}
        onOpenChange={setInfoOpen}
        subtitle={t("history:timeline.headerSubtitle")}
        riskSignal={riskQuery.data ?? null}
        riskLoading={riskQuery.isLoading}
        onRetryRisk={() => void riskQuery.refetch()}
      />



      {status === "loading" && (
        <LifeTimelineSkeleton />
      )}
      {status === "error" && (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-6 text-sm text-destructive">
          {t("history:timeline.errorPrefix")}{error ? ` — ${error}` : ""}.{" "}
          <button
            type="button"
            onClick={() => void load()}
            className="font-medium underline underline-offset-2"
          >
            {t("history:timeline.retry", { defaultValue: t("history:retry") })}
          </button>
        </div>
      )}
      {status === "empty" && (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {t("history:timeline.empty")}
        </div>
      )}

      <TimelineTagBar
        conceptTags={conceptTags}
        activeTags={activeTags}
        conditions={conditions}
        onTagsChange={setActiveTags}
        onConditionsChange={setConditions}
        matchedCount={isFiltering ? matchedIso.size : undefined}
      />

      {singleNumericMetric ? (
        <div className="flex items-center justify-end">
          <TimeRangePresetBar
            active={metricRange}
            onSelect={setMetricRange}
          />
        </div>
      ) : null}



      {/* Predictive banner now lives inside <TimelineInfoDrawer />. */}

      <SuggestedActivityQueueSection />

      {view === "calendar" ? (
        <TimelineCalendarView
          days={calendarDays}
          onPickDay={(iso) => {
            if (selection.selectMode) {
              selection.toggle(iso);
              return;
            }
            setSelectedDay(iso);
          }}
          onLongPressDay={(iso) => selection.enterWith(iso)}
          selectedIso={selection.selectMode ? selection.selected : undefined}
          matchedIso={isFiltering ? matchedIso : undefined}
          onMonthChange={(monthStart) => void loadMonth(monthStart)}
          selectMode={selection.selectMode}
          onToggleSelectMode={() =>
            selection.selectMode ? selection.exit() : selection.enterWith("")
          }
        />
      ) : (
        <div className="relative flex gap-4 min-w-0 w-full max-w-full">
          <ol className="flex flex-1 flex-col gap-2 min-w-0 max-w-full">
            {(() => {
              const out: React.ReactNode[] = [];
              const today = todayIso();
              let dividerInserted = false;
              for (const row of rendered) {
                if (row.kind === "day") {
                  const isMatch = matchedIso.has(row.day.dayDate);
                  // Hide unmatched days when filtering and the "show empty"
                  // toggle is OFF, but always keep today + future rows
                  // visible so the user retains an entry point.
                  if (
                    isFiltering &&
                    !isMatch &&
                    !showEmpty &&
                    !row.day.isFuture &&
                    row.day.dayDate !== todayIso()
                  ) {
                    continue;
                  }
                  if (!dividerInserted && !row.day.isFuture) {
                    out.push(
                      <li
                        key="future-past-divider"
                        aria-hidden="true"
                        className="my-8 border-t-2 border-dashed border-border"
                      />,
                    );
                    dividerInserted = true;
                  }
                  out.push(
                    <HeatmapRow
                      key={row.day.dayDate}
                      row={row.day}
                      metric={activeMetric}
                      highlighted={isFiltering && isMatch}
                      activeFilterIds={activeFilterIds}
                      tagDefLookup={tagDefLookup}
                      backfillThresholdMonths={backfillThresholdMonths}
                      heatmapOverride={metricHeatmap?.[row.day.dayDate] ?? null}
                      suppressYellowRing={metricHeatmap !== null}
                      selectMode={selection.selectMode}
                      isSelected={selection.has(row.day.dayDate)}
                      onLongPress={() => selection.enterWith(row.day.dayDate)}
                      onOpen={() => {
                        if (selection.selectMode) {
                          selection.toggle(row.day.dayDate);
                          return;
                        }
                        // Future days: skip the (empty) DailyDrawer and jump
                        // straight into the linked document drawer.
                        if (row.day.isFuture && row.day.linkedDocumentIds.length > 0) {
                          dispatchOpenDocument(row.day.linkedDocumentIds[0], row.day.dayDate);
                          return;
                        }
                        setSelectedDay(row.day.dayDate);
                      }}
                    />,
                  );
                } else {
                  out.push(
                    <li
                      key={`gap-${row.fromDate}-${row.toDate}`}
                      className="flex items-center justify-center rounded-lg border border-dashed border-border bg-card/50 py-2 text-xs italic text-muted-foreground"
                      aria-label={t("history:timeline.quietDaysAria", { count: row.count, from: row.fromDate, to: row.toDate })}
                    >
                      {t("history:timeline.quietDays", { count: row.count })}
                    </li>,
                  );
                }
              }
              // If the timeline contains only future rows, still draw the divider at the bottom.
              if (!dividerInserted && rendered.length > 0) {
                out.push(
                  <li
                    key="future-past-divider-tail"
                    aria-hidden="true"
                    className="my-8 border-t-2 border-dashed border-border"
                  />,
                );
              }
              void today;
              return out;
            })()}
          </ol>

          {years.length > 1 && (
            <nav
              aria-label={t("history:timeline.yearAnchors")}
              className="sticky top-4 hidden h-fit flex-col items-center gap-1 rounded-full border border-border bg-card/80 px-2 py-3 text-xs font-medium text-muted-foreground backdrop-blur md:flex"
            >
              {years.map((y) => (
                <a
                  key={y}
                  href={`#year-${y}`}
                  className="rounded-full px-2 py-1 transition-colors hover:bg-muted/60 hover:text-foreground"
                >
                  {y}
                </a>
              ))}
            </nav>
          )}
        </div>
      )}

      {selection.selectMode && (
        <>
          <div className="fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-2 border-b border-border bg-card/95 px-4 py-2 backdrop-blur">
            <span className="text-sm font-semibold">
              {t("history:bulk.selectedCount", {
                defaultValue: "{{count}} selected",
                count: selection.count,
              })}
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => selection.clear()}>
                {t("history:bulk.clear", { defaultValue: "Clear" })}
              </Button>
              <Button size="sm" variant="outline" onClick={() => selection.exit()}>
                {t("common:cancel", { defaultValue: "Cancel" })}
              </Button>
            </div>
          </div>
          {selection.count > 0 && (
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-100"
            >
              <PenLine className="h-4 w-4" aria-hidden="true" />
              {t("history:bulk.fab", {
                defaultValue: "Edit {{count}} days",
                count: selection.count,
              })}
            </button>
          )}
        </>
      )}

      <BulkEditDrawer
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        selectedDates={Array.from(selection.selected)}
        onSaved={() => {
          selection.exit();
          void load();
        }}
      />


      <DailyDrawer
        dayDate={selectedDay}
        onOpenChange={(open) => {
          if (!open) setSelectedDay(null);
        }}
        />

      <RetroactiveLogDrawer
        date={globalAddDate}
        onOpenChange={(open) => {
          if (!open) setGlobalAddDate(null);
        }}
        onSaved={() => {
          setGlobalAddDate(null);
          void load();
        }}
      />

      <RemindersDrawer open={remindersOpen} onOpenChange={setRemindersOpen} />

      <Drawer open={newDayPickerOpen} onOpenChange={setNewDayPickerOpen}>
        <DrawerContent className="max-h-[88vh]">
          <DrawerHeader className="px-4 pb-2 pt-2 sm:px-6">
            <DrawerTitle>{t("history:timeline.createDay")}</DrawerTitle>
            <DrawerDescription>
              {t("history:timeline.createDayPickerHint", {
                defaultValue: "Wähle das Datum, für das du Daten erfassen willst.",
              })}
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col items-center gap-3 px-4 pb-4 sm:px-6">
            <Calendar
              mode="single"
              selected={newDayDraft}
              onSelect={(d) => setNewDayDraft(d ?? undefined)}
              disabled={(d) => d > new Date()}
              initialFocus
              className={cn("p-3 pointer-events-auto rounded-md border")}
            />
          </div>
          <DrawerFooter className="px-4 pt-2 sm:px-6">
            <Button
              disabled={!newDayDraft}
              onClick={() => {
                if (!newDayDraft) return;
                const y = newDayDraft.getFullYear();
                const m = String(newDayDraft.getMonth() + 1).padStart(2, "0");
                const day = String(newDayDraft.getDate()).padStart(2, "0");
                const iso = `${y}-${m}-${day}`;
                setNewDayPickerOpen(false);
                setGlobalAddDate(iso);
              }}
            >
              {t("history:timeline.createDay")}
            </Button>
            <Button variant="outline" onClick={() => setNewDayPickerOpen(false)}>
              {t("common:cancel", { defaultValue: "Abbrechen" })}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </section>
  );
}

/* ============================================================ */
/* Heatmap row                                                   */
/* ============================================================ */

type RenderRow =
  | { kind: "day"; day: DayRow }
  | { kind: "gap"; count: number; fromDate: string; toDate: string };

function withForcedToday(days: DayRow[], today: string): DayRow[] {
  if (days.some((d) => d.dayDate === today)) return days;
  const synthetic: DayRow = {
    dayDate: today,
    moodAvg: null,
    sleepAvg: null,
    eventCount: 0,
    documentCount: 0,
    logbookCount: 0,
    nutritionCount: 0,
    plannerCount: 0,
    healthCount: 0,
    hasClinic: false,
    hasHoliday: false,
    hasDocument: false,
    hasMeltdown: false,
    dominantTags: [],
    summary: null,
    badges: [],
    isFuture: false,
    pendingTodoCount: 0,
    resolvedTodoCount: 0,
    linkedDocumentIds: [],
    hasMedical: false,
    eventSummary: null,
    futureAppointmentTitles: [],
    futureAppointmentCount: 0,
    metricAverages: {},
    metricPresence: [],
    metricSamples: {},
  };
  // days are sorted newest-first; splice today after all future rows.
  const out = [...days];
  let idx = out.findIndex((d) => d.dayDate <= today);
  if (idx === -1) idx = out.length;
  out.splice(idx, 0, synthetic);
  return out;
}

function bucketDays(days: DayRow[], showEmpty: boolean, today: string): RenderRow[] {
  if (showEmpty) return days.map((d) => ({ kind: "day", day: d }));
  const out: RenderRow[] = [];
  let gap: { count: number; from: string; to: string } | null = null;
  for (const d of days) {
    const empty =
      !d.isFuture &&
      d.dayDate !== today &&
      d.eventCount === 0 &&
      d.moodAvg === null &&
      d.sleepAvg === null &&
      d.pendingTodoCount === 0 &&
      d.resolvedTodoCount === 0;
    if (empty) {
      if (!gap) gap = { count: 1, from: d.dayDate, to: d.dayDate };
      else {
        gap.count += 1;
        gap.from = d.dayDate;
      }
    } else {
      if (gap) {
        out.push({ kind: "gap", count: gap.count, fromDate: gap.from, toDate: gap.to });
        gap = null;
      }
      out.push({ kind: "day", day: d });
    }
  }
  if (gap) out.push({ kind: "gap", count: gap.count, fromDate: gap.from, toDate: gap.to });
  return out;
}

function metricValue(day: DayRow, metric: Metric | null): number | null {
  if (!metric) return null;
  if (metric.key === "mood") return day.moodAvg;
  if (metric.key === "sleep") return day.sleepAvg;
  return null;
}

function HeatmapRow({
  row,
  metric,
  onOpen,
  highlighted = false,
  selectMode = false,
  isSelected = false,
  onLongPress,
  activeFilterIds = [],
  tagDefLookup,
  backfillThresholdMonths = 6,
  heatmapOverride = null,
  suppressYellowRing = false,
}: {
  row: DayRow;
  metric: Metric | null;
  onOpen: () => void;
  /** Phase 3 — pastel yellow highlight when this day matches the active tag filter. */
  highlighted?: boolean;
  /** Phase 5 — multi-select state. */
  selectMode?: boolean;
  isSelected?: boolean;
  onLongPress?: () => void;
  /** Active tag/condition ids → exclusive chip rendering when present. */
  activeFilterIds?: readonly string[];
  /** Lookup so chips know each tag's kind/label/unit. */
  tagDefLookup?: ReadonlyMap<string, RowChipTagDef>;
  /** Phase 3B — family backfill threshold (months). OCR chips on rows older than this render a "Backfill" pill. */
  backfillThresholdMonths?: number;
  /** Single-metric yellow heatmap override (`buildMetricHeatmap`). */
  heatmapOverride?: HeatmapEntry | null;
  /** Disable the yellow filter-match ring when the heatmap is doing the work. */
  suppressYellowRing?: boolean;
}) {
  const longPress = useLongPress(() => onLongPress?.(), { delayMs: 500 });
  const { t, i18n } = useTranslation(["history"]);
  const value = metricValue(row, metric);

  // Apple-style: clean white default. Yellow heatmap only when a metric
  // filter is active (heatmapOverride is supplied by the parent).
  const bg = heatmapOverride?.bg ?? "oklch(1 0 0)";
  const fgOnDark = heatmapOverride ? heatmapOverride.fgOnDark : false;

  const d = new Date(`${row.dayDate}T12:00:00`);
  const isToday = row.dayDate === new Date().toISOString().slice(0, 10);

  // Future days suppress the heatmap fill so the dashed wrapper reads cleanly.
  const futureBg = row.isFuture;
  const effectiveBg = futureBg ? "transparent" : bg;
  const effectiveFgOnDark = futureBg ? false : fgOnDark;
  const showYellowRing = highlighted && !suppressYellowRing;


  const chips: RowChipDef[] = useMemo(() => {
    if (!tagDefLookup || activeFilterIds.length === 0) return [];
    return buildRowChips(activeFilterIds, row, tagDefLookup);
  }, [activeFilterIds, tagDefLookup, row]);
  const isFilterRowMode = chips.length > 0;

  const valueText = value === null ? t("history:timeline.rowAriaNoData") : value.toFixed(1);
  const eventsText = t("history:events", { count: row.eventCount });
  const todosText = row.pendingTodoCount
    ? t("history:timeline.rowAriaPending", { count: row.pendingTodoCount })
    : "";
  const ariaLabel = `${formatRowDate(d, i18n.language)}, ${metric?.label ?? ""} ${valueText}, ${eventsText}${todosText}`;

  return (
    <li className="group relative min-w-0 w-full max-w-full">
      {selectMode && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute left-2 top-1/2 z-10 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors",
            isSelected
              ? "border-blue-600 bg-blue-600 text-white"
              : "border-white/80 bg-black/20 text-transparent",
          )}
        >
          <Check className="h-3.5 w-3.5" />
        </span>
      )}
      <button
        type="button"
        onClick={onOpen}
        {...longPress}
        style={{
          backgroundColor: showYellowRing
            ? "color-mix(in oklab, #fef9c3 55%, " + effectiveBg + ")"
            : effectiveBg,
          // P0 scroll fix: allow native vertical scrolling on the day card.
          // Long-press still works because pointer-move >8px cancels the timer.
          touchAction: "pan-y",
          userSelect: "none",
          WebkitUserSelect: "none",
        }}
        className={cn(
          "flex w-full items-center gap-3 overflow-hidden rounded-xl text-left shadow-sm transition-all",
          "py-2 pl-2 pr-4",
          selectMode && "pl-10",
          "hover:-translate-y-px hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          row.isFuture
            ? "border-2 border-dashed border-border bg-card/40"
            : "border",
          !row.isFuture && (isToday ? "border-primary/60 ring-1 ring-primary/30" : "border-border"),
          row.hasMedical && "border-l-4 border-l-rose-500",
          effectiveFgOnDark ? "text-white" : "text-foreground",
          showYellowRing && "ring-2 ring-yellow-300/80 ring-offset-1 ring-offset-background dark:ring-yellow-500/40",
          isSelected && "ring-2 ring-blue-500",
        )}
        aria-label={ariaLabel}
      >
        <BadgeStack badges={row.badges} />
        {row.hasMedical && (
          <span
            className="flex h-5 w-5 items-center justify-center rounded-sm bg-rose-500 text-white"
            aria-label={t("history:timeline.medical")}
            title={t("history:timeline.medical")}
          >
            <Stethoscope className="h-3 w-3" aria-hidden="true" />
          </span>
        )}

        <div
          className={cn(
            "flex shrink-0 flex-col rounded-md px-2 py-1",
            isWeekend(row.dayDate) &&
              "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900",
          )}
        >
          <span
            className={cn(
              "text-sm font-semibold",
              isToday && "underline underline-offset-2",
            )}
          >
            {formatRowDate(d, i18n.language)}
          </span>
          <span
            className={cn(
              "text-[10px] uppercase tracking-wider",
              isWeekend(row.dayDate)
                ? "text-white/75 dark:text-slate-900/70"
                : effectiveFgOnDark
                  ? "text-white/70"
                  : "text-muted-foreground",
            )}
          >
            {row.dayDate}
          </span>
        </div>

        <div
          className={cn(
            "ml-auto flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto hide-scrollbar touch-pan-x text-xs max-w-[65vw] sm:max-w-none",
            effectiveFgOnDark ? "text-white/90" : "text-muted-foreground",
          )}
        >
          {!isFilterRowMode && row.pendingTodoCount > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-destructive px-2 py-1.5 text-sm font-bold leading-none text-destructive-foreground md:px-3">
              <PenLine className="h-4 w-4" aria-hidden="true" />
              {row.pendingTodoCount}
            </span>
          )}
          {!isFilterRowMode && row.pendingTodoCount === 0 && row.resolvedTodoCount > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-600 px-2 py-1.5 text-sm font-bold leading-none text-white md:px-3">
              <Check className="h-4 w-4" aria-hidden="true" />
              {row.resolvedTodoCount}
            </span>
          )}

          {!isFilterRowMode && (() => {
            if (row.futureAppointmentCount > 0 && row.futureAppointmentTitles.length > 0) {
              const first = row.futureAppointmentTitles[0];
              const short = first.split(/\s+/).slice(0, 3).join(" ");
              return (
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1.5 text-sm font-medium leading-none",
                    effectiveFgOnDark ? "bg-white/15 text-white/95" : "bg-muted text-foreground",
                  )}
                  title={row.futureAppointmentTitles.join(" · ")}
                >
                  <CalendarIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {row.futureAppointmentCount > 1 && (
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums",
                        effectiveFgOnDark ? "bg-white/25 text-white" : "bg-background text-foreground",
                      )}
                    >
                      {row.futureAppointmentCount}
                    </span>
                  )}
                  <span className="whitespace-nowrap">{short}</span>
                </span>
              );
            }
            if (row.eventSummary) {
              return (
                <span className="shrink-0 whitespace-nowrap rounded-full bg-muted px-2 py-1.5 text-sm font-medium leading-none text-foreground">
                  {row.eventSummary}
                </span>
              );
            }
            return null;
          })()}


          {isFilterRowMode ? (
            chips.map((chip) => {
              const prov = chip.source || chip.originLabel
                ? formatProvenance(
                    { source: chip.source, originLabel: chip.originLabel },
                    (k: string, opts?: { defaultValue?: string }) => t(`history:${k}`, opts ?? {}),
                  )
                : null;
              // Phase 3B — "Backfill" pill: OCR rows older than the family
              // backfill threshold render an extra marker so caregivers see
              // at a glance which clinical entries were historical imports.
              const isBackfill = (() => {
                if (chip.source !== "ocr_drive") return false;
                const ageMs = Date.now() - new Date(`${row.dayDate}T12:00:00`).getTime();
                const ageMonths = ageMs / (1000 * 60 * 60 * 24 * 30.4375);
                return ageMonths > backfillThresholdMonths;
              })();
              return (
                <span
                  key={chip.key}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium leading-none",
                    effectiveFgOnDark
                      ? "bg-white/20 text-white"
                      : "bg-background/70 text-foreground",
                  )}
                >
                  {chip.kind === "numeric" && chip.valueText !== null ? (
                    <span className="font-mono tabular-nums">{chip.valueText}</span>
                  ) : chip.kind === "numeric" ? (
                    <span className="font-mono tabular-nums opacity-60">—</span>
                  ) : null}
                  <span className="capitalize opacity-90">{chip.label}</span>
                  {prov ? (
                    <span
                      className="ml-1 inline-flex items-center gap-1 opacity-70"
                      title={prov.text}
                    >
                      <span aria-hidden>•</span>
                      <span aria-hidden className="text-[11px] leading-none">
                        {prov.kind === "document"
                          ? "📄"
                          : prov.kind === "manual"
                            ? "🖊️"
                            : prov.kind === "device"
                              ? "📱"
                              : prov.kind === "rollup"
                                ? "📊"
                                : "☝️"}
                      </span>
                      <span className="max-w-[14ch] truncate sm:max-w-[18ch]">{prov.text}</span>
                    </span>
                  ) : null}

                  {isBackfill ? (
                    <span
                      className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300"
                      title={t("history:timeline.backfillPillTitle", { months: backfillThresholdMonths })}
                    >
                      <span aria-hidden>📦</span>
                      <span>{t("history:timeline.backfillPill")}</span>
                    </span>
                  ) : null}
                </span>
              );
            })
          ) : (
            <>
              {row.dominantTags.slice(0, 3).map((t) => (
                <span
                  key={t}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium leading-none",
                    effectiveFgOnDark
                      ? "bg-white/15 text-white/90"
                      : "bg-background/70 text-muted-foreground",
                  )}
                >
                  {t}
                </span>
              ))}

              {row.documentCount > 0 && <Pill icon={FileText} count={row.documentCount} dark={effectiveFgOnDark} />}
              {row.logbookCount > 0 && <Pill icon={ActivityIcon} count={row.logbookCount} dark={effectiveFgOnDark} />}
              {row.nutritionCount > 0 && <Pill icon={Utensils} count={row.nutritionCount} dark={effectiveFgOnDark} />}
              {row.healthCount > 0 && <Pill icon={Heart} count={row.healthCount} dark={effectiveFgOnDark} />}
              {row.plannerCount > 0 && <Pill icon={CheckCircle2} count={row.plannerCount} dark={effectiveFgOnDark} />}

              {value !== null && !row.isFuture && (
                <span
                  className={cn(
                    "shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums",
                    effectiveFgOnDark ? "bg-white/20 text-white" : "bg-background/70 text-foreground",
                  )}
                >
                  {value.toFixed(1)}
                </span>
              )}
            </>
          )}
        </div>
      </button>
    </li>
  );
}

function Pill({
  icon: Icon,
  count,
  dark = false,
}: {
  icon: typeof FileText;
  count: number;
  dark?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono tabular-nums",
        dark ? "bg-white/20 text-white" : "bg-background/70 text-foreground",
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {count}
    </span>
  );
}

function formatRowDate(d: Date, locale?: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - target.getTime()) / 86400000);
  if (diff === 0) return locale === "de" ? "Heute" : "Today";
  if (diff === 1) return locale === "de" ? "Gestern" : "Yesterday";
  return d.toLocaleDateString(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: target.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
  });
}

/* ============================================================ */
/* Badge stack (left-edge color + icon)                          */
/* ============================================================ */

function BadgeStack({ badges }: { badges: Badge[] }) {
  const { t } = useTranslation(["history"]);
  if (badges.length === 0) {
    return <span className="block w-2 self-stretch" aria-hidden="true" />;
  }
  return (
    <span
      className="flex flex-col gap-0.5 self-stretch py-0.5"
      aria-label={t("history:timeline.markersAria", { count: badges.length })}
    >
      {badges.slice(0, 4).map((b) => (
        <BadgeChip key={b.id} badge={b} />
      ))}
    </span>
  );
}

function BadgeChip({ badge }: { badge: Badge }) {
  const palette = badgePalette(badge.kind);
  const Icon = palette.icon;
  return (
    <span
      title={badge.label ?? badge.kind}
      className={cn(
        "flex h-5 w-5 items-center justify-center rounded-sm",
        palette.bg,
        palette.text,
      )}
      aria-label={badge.label ?? badge.kind}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
    </span>
  );
}

function badgePalette(kind: string): {
  bg: string;
  text: string;
  icon: typeof FileText;
} {
  switch (kind) {
    case "clinic":
    case "hospital":
      return { bg: "bg-destructive", text: "text-destructive-foreground", icon: Heart };
    case "holiday":
      return { bg: "bg-yellow-400", text: "text-yellow-950", icon: Sun };
    case "meltdown":
      return { bg: "bg-orange-500", text: "text-white", icon: AlertTriangle };
    case "document":
      return { bg: "bg-foreground", text: "text-background", icon: FileText };
    default:
      return { bg: "bg-muted", text: "text-muted-foreground", icon: CalendarDays };
  }
}

/* ============================================================ */
/* (MetricSelector removed — yellow heatmap is driven by active   */
/* TimelineTagBar metric conditions now.)                          */
/* ============================================================ */



/* ============================================================ */
/* Daily drawer (Trello-style)                                   */
/* ============================================================ */

function DailyDrawer({
  dayDate,
  onOpenChange,
}: {
  dayDate: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, i18n } = useTranslation(["history"]);
  const open = dayDate !== null;
  const getDay = useServerFn(getTimelineDayFn);
  const archive = useServerFn(archiveTimelineCardFn);
  const [columns, setColumns] = useState<Column[]>([]);
  const [status, setStatus] = useState<"loading" | "idle" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [activeColIndex, setActiveColIndex] = useState(0);
  const [quickAddKind, setQuickAddKind] = useState<CardKind | null>(null);
  const [allAtOnceOpen, setAllAtOnceOpen] = useState(false);
  const [healthLogOpen, setHealthLogOpen] = useState(false);
  const [medicationCreateOpen, setMedicationCreateOpen] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const colRefs = useRef<Array<HTMLDivElement | null>>([]);

  const isFutureDay = !!dayDate && isFutureDayPolicy(dayDate);
  const allowedCols = useMemo(
    () => (dayDate ? allowedColumnsForDate(dayDate) : null),
    [dayDate],
  );
  const dailyEntriesHook = useDailyEntries(isFutureDay ? null : dayDate, {
    includeArchived: showArchived,
  });

  async function load() {
    if (!dayDate) return;
    try {
      setStatus("loading");
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      const res = await getDay({
        data: { accessToken, dayDate, includeArchived: showArchived },
      });
      setColumns(res.columns);
      setStatus("idle");
    } catch (err) {
      setError(err instanceof Error ? err.message : "day-load-failed");
      setStatus("error");
    }
  }

  useEffect(() => {
    if (open) void load();
    else {
      setColumns([]);
      setActiveColIndex(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dayDate, showArchived]);

  // Phase 4: re-fetch when the nested MedicalDocumentDrawer closes so a
  // resolved To-Do morphs into a Document card immediately.
  useEffect(() => {
    if (!open) return;
    const handler = () => { void load(); };
    window.addEventListener(DOC_CLOSED_EVENT, handler);
    return () => window.removeEventListener(DOC_CLOSED_EVENT, handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dayDate, showArchived]);

  // Pagination dots tracker
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            const idx = colRefs.current.findIndex((el) => el === e.target);
            if (idx >= 0) setActiveColIndex(idx);
          }
        }
      },
      { root: track, threshold: 0.55 },
    );
    colRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [columns]);

  async function handleArchive(card: Card, archiveFlag: boolean) {
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      await archive({
        data: { accessToken, cardId: card.id, cardKind: card.kind, archive: archiveFlag },
      });
      void load();
    } catch (err) {
      console.error("[timeline] archive failed", err);
    }
  }

  const headerDate = dayDate
    ? new Date(`${dayDate}T12:00:00`).toLocaleDateString(i18n.language, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="h-[88vh]">
        <DrawerHeader className="px-4 pb-2 pt-2 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="text-left">
              <DrawerTitle>{headerDate}</DrawerTitle>
              <DrawerDescription>
                {t("history:timeline.drawer.swipeHint")}
              </DrawerDescription>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="show-archived"
                checked={showArchived}
                onCheckedChange={setShowArchived}
              />
              <Label htmlFor="show-archived" className="text-xs text-muted-foreground">
                {t("history:timeline.drawer.showArchived")}
              </Label>
            </div>
          </div>
        </DrawerHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-2 sm:px-4">
          {status === "loading" && (
            <p className="px-4 py-6 text-sm text-muted-foreground">{t("history:timeline.drawer.loadingDay")}</p>
          )}
          {status === "error" && (
            <p className="px-4 py-6 text-sm text-destructive">
              {t("history:timeline.drawer.errorDay")}{error ? ` — ${error}` : ""}.
            </p>
          )}
          {status === "idle" && (
            <>
              {!isFutureDay && dayDate ? (
                <div className="mb-3 flex justify-end px-1">
                  <EnterDailyDataButton onClick={() => setAllAtOnceOpen(true)} />
                </div>
              ) : null}
              <div
                ref={trackRef}
                className={cn(
                  "flex min-h-0 flex-1 gap-3 overflow-x-auto pb-3",
                  // Mobile: horizontal scroll-snap with peek
                  "snap-x snap-mandatory scroll-px-3",
                  // Desktop: relaxed flex, all columns visible
                  "lg:snap-none lg:overflow-x-hidden",
                )}
                style={{ scrollbarWidth: "thin" }}
              >
                {sortColumns(columns)
                  .filter((col) => !allowedCols || allowedCols.has(col.kind))
                  .map((col, idx) => (
                  <div
                    key={col.kind}
                    ref={(el) => { colRefs.current[idx] = el; }}
                    className={cn(
                      // Mobile = ~88vw so the next col peeks ~12vw on the right
                      "flex h-full min-h-0 shrink-0 snap-start flex-col gap-2 rounded-xl border border-border/70 bg-muted/40 p-3 shadow-sm",
                      "w-[88vw]",
                      "lg:w-auto lg:flex-1 lg:basis-0 lg:min-w-0",
                    )}
                  >
                    <ColumnHeader
                      column={col}
                      onAdd={() => {
                        if (col.kind === "health") setHealthLogOpen(true);
                        else if (col.kind === "medication") setMedicationCreateOpen(true);
                        else setQuickAddKind(col.kind);
                      }}
                    />
                    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pr-1">
                      {!isFutureDay && col.kind === "logbook" && dayDate ? (
                        <LogbookEntriesPanel hook={dailyEntriesHook} dayDate={dayDate} />
                      ) : null}
                      {!isFutureDay && col.kind === "nutrition" && dayDate ? (
                        <NutritionEntriesPanel hook={dailyEntriesHook} dayDate={dayDate} />
                      ) : null}
                      {col.cards.length === 0 && col.kind !== "logbook" && col.kind !== "nutrition" ? (
                        <p className="px-1 py-3 text-xs italic text-muted-foreground">
                          {t("history:timeline.drawer.noKind", { label: t(`history:timeline.columnKind.${col.kind}`).toLowerCase() })}
                        </p>
                      ) : (
                        col.cards.map((card) => (
                          <CardView
                            key={card.id}
                            card={card}
                            activeDate={dayDate}
                            onArchive={() => handleArchive(card, true)}
                            onRestore={() => handleArchive(card, false)}
                          />
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {isFutureDay && (
                <p className="px-2 pb-1 text-center text-[11px] italic text-muted-foreground">
                  {t("history:view.futureBadge")}
                </p>
              )}

              {/* Mobile pagination dots */}
              <div
                className="flex items-center justify-center gap-1.5 py-2 lg:hidden"
                aria-label={t("history:timeline.drawer.columnPagination")}
              >
                {sortColumns(columns)
                  .filter((c) => !allowedCols || allowedCols.has(c.kind))
                  .map((c, idx) => (
                  <button
                    key={c.kind}
                    type="button"
                    onClick={() => {
                      colRefs.current[idx]?.scrollIntoView({
                        behavior: "smooth",
                        inline: "start",
                        block: "nearest",
                      });
                    }}
                    className={cn(
                      "h-2 rounded-full transition-all",
                      idx === activeColIndex ? "w-5 bg-foreground" : "w-2 bg-muted-foreground/40",
                    )}
                    aria-label={t("history:timeline.drawer.goToColumn", { label: t(`history:timeline.columnKind.${c.kind}`) })}
                    aria-current={idx === activeColIndex ? "true" : undefined}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        <QuickAddDrawer
          kind={quickAddKind}
          dayDate={dayDate}
          onOpenChange={(open) => {
            if (!open) setQuickAddKind(null);
          }}
          onSaved={() => {
            setQuickAddKind(null);
            void load();
          }}
        />

        <AllAtOnceDrawer
          open={allAtOnceOpen}
          dayDate={dayDate}
          hook={dailyEntriesHook}
          onOpenChange={(open) => {
            setAllAtOnceOpen(open);
            if (!open) void load();
          }}
        />

        <HealthLoggingDrawer
          open={healthLogOpen}
          dayDate={dayDate}
          onOpenChange={setHealthLogOpen}
          onSaved={() => void load()}
        />

        <MedicationCreateDrawer
          open={medicationCreateOpen}
          onOpenChange={setMedicationCreateOpen}
          onCreated={() => void load()}
        />
      </DrawerContent>
    </Drawer>
  );
}

/**
 * Weighted column priority:
 *  1. Documents (always first)
 *  2. Visual Plan (always second)
 *  3. Other columns that have data (in default order)
 *  4. Empty columns (pushed to the end)
 *
 * Empty-day override (no cards anywhere): force the entry-friendly order
 * [Logbook, Nutrition, Health, Documents, Plan] so admins land on the
 * data-entry columns first.
 */
function sortColumns(cols: Column[]): Column[] {
  const totalCards = cols.reduce((sum, c) => sum + c.cards.length, 0);

  if (totalCards === 0) {
    const EMPTY_PRIORITY: Record<CardKind, number> = {
      logbook: 0,
      nutrition: 1,
      health: 2,
      medication: 3,
      document: 4,
      plan: 5,
    };
    return [...cols].sort(
      (a, b) => (EMPTY_PRIORITY[a.kind] ?? 99) - (EMPTY_PRIORITY[b.kind] ?? 99),
    );
  }

  const PRIORITY: Record<CardKind, number> = {
    document: 0,
    plan: 1,
    logbook: 2,
    nutrition: 3,
    health: 4,
    medication: 5,
  };
  return [...cols].sort((a, b) => {
    const aEmpty = a.cards.length === 0 ? 1 : 0;
    const bEmpty = b.cards.length === 0 ? 1 : 0;
    if (aEmpty !== bEmpty) return aEmpty - bEmpty;
    return (PRIORITY[a.kind] ?? 99) - (PRIORITY[b.kind] ?? 99);
  });
}

function ColumnHeader({
  column,
  onAdd,
}: {
  column: Column;
  onAdd?: () => void;
}) {
  const { t } = useTranslation(["history"]);
  const Icon = COLUMN_ICON[column.kind];
  const label = t(`history:timeline.columnKind.${column.kind}`);
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-1">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <h3 className="text-sm font-semibold">{label}</h3>
        <span className="rounded-full bg-background px-2 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
          {column.cards.length}
        </span>
      </div>
      {onAdd && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={onAdd}
          aria-label={t("history:timeline.drawer.addColumn", { label })}
          title={t("history:timeline.drawer.addColumn", { label })}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

function CardView({
  card,
  activeDate,
  onArchive,
  onRestore,
}: {
  card: Card;
  activeDate?: string | null;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const { t, i18n } = useTranslation(["history"]);
  const variant = card.metadata.cardVariant as string | undefined;
  const documentId = card.metadata.documentId as string | undefined;
  const isTodo = variant === "todo";
  const isDocLike = variant === "todo" || variant === "document";
  const resolved = card.metadata.resolved === true;
  const dueTime = card.metadata.dueTime as string | undefined;
  const isAppointmentCard =
    (card.metadata.kind as string | undefined) === "appointment" ||
    isTodo === false && card.kind === "document" && !!dueTime;
  const TitleIcon = isAppointmentCard ? CalendarDays : isTodo ? ListTodo : FileText;
  const provenance =
    card.kind === "health" || card.kind === "medication"
      ? formatProvenance(
          {
            source: card.metadata.source as string | null | undefined,
            originLabel: card.metadata.originLabel as string | null | undefined,
          },
          (k: string, opts?: { defaultValue?: string }) => t(`history:${k}`, opts ?? {}),
        )
      : null;

  const handleOpen = () => {
    if (isDocLike && documentId) dispatchOpenDocument(documentId, activeDate ?? null);
  };

  return (
    <article
      className={cn(
        "rounded-lg border border-border bg-card p-2.5 text-sm shadow-sm",
        card.isArchived && "opacity-60",
        isTodo && !resolved && "border-zinc-700 bg-zinc-900 text-zinc-100 border-l-4 border-l-rose-500",
        isDocLike && documentId && "cursor-pointer transition-colors",
        isDocLike && documentId && !(isTodo && !resolved) && "hover:bg-muted/40",
        isTodo && !resolved && "hover:bg-zinc-800",
      )}
      onClick={isDocLike && documentId ? handleOpen : undefined}
      role={isDocLike && documentId ? "button" : undefined}
      tabIndex={isDocLike && documentId ? 0 : undefined}
      onKeyDown={
        isDocLike && documentId
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleOpen();
              }
            }
          : undefined
      }
    >
      {/* Visual Plan column shows the actual AAC symbol */}
      {card.kind === "plan" && (
        <div className="mb-2 flex h-20 items-center justify-center overflow-hidden rounded-md border border-dashed border-border bg-background">
          {card.symbolUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={card.symbolUrl}
              alt={card.symbolAlt ?? card.title}
              className="h-full w-full object-contain"
              loading="lazy"
            />
          ) : (
            <ImageOff className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          )}
        </div>
      )}

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "flex flex-nowrap items-center gap-1.5 font-medium",
              isTodo && !resolved ? "text-zinc-100" : "text-foreground",
            )}
          >
            {isTodo && !resolved && (
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rounded-full bg-rose-500"
              />
            )}
            <TitleIcon className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
            <span className="block truncate whitespace-nowrap max-w-[140px] md:max-w-[300px]">
              {card.title}
            </span>
          </p>
          {card.subtitle && (
            <p
              className={cn(
                "truncate text-xs",
                isTodo && !resolved ? "text-zinc-300" : "text-muted-foreground",
              )}
            >
              {card.subtitle}
            </p>
          )}
          {provenance ? (
            <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-muted-foreground">
              <span aria-hidden>•</span>
              {provenance.isDocument ? (
                <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : provenance.isDevice ? (
                <ActivityIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : null}
              <span className="truncate">{provenance.text}</span>
            </p>
          ) : null}
          {isTodo && dueTime && (
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-rose-300">
              {t("history:timeline.card.due", { time: dueTime })}
            </p>
          )}
        </div>
        {card.isArchived ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => { e.stopPropagation(); onRestore(); }}
            aria-label={t("history:timeline.card.restore")}
            title={t("history:timeline.card.restore")}
          >
            <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => { e.stopPropagation(); onArchive(); }}
            aria-label={t("history:timeline.card.archive")}
            title={t("history:timeline.card.archive")}
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        )}
      </div>

      {card.body && (
        <p
          className={cn(
            "mt-1.5 whitespace-pre-wrap text-xs",
            isTodo && !resolved ? "text-zinc-200" : "text-foreground/80",
          )}
        >
          {card.body}
        </p>
      )}

      {Array.isArray(card.metadata.tags) && card.metadata.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {(card.metadata.tags as string[]).slice(0, 6).map((t) => (
            <span
              key={t}
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px]",
                isTodo && !resolved
                  ? "bg-zinc-800 text-zinc-300"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {t}
            </span>
          ))}
        </div>
      )}

      {card.occurredAt && !isTodo && (
        <p className="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {formatTime(card.occurredAt, i18n.language)}
        </p>
      )}

      {card.isArchived && (
        <div className="mt-1.5 flex items-center gap-1 text-[10px] text-muted-foreground">
          <RotateCcw className="h-3 w-3" aria-hidden="true" /> {t("history:timeline.card.archived")}
        </div>
      )}
    </article>
  );
}

function formatTime(iso: string, locale?: string) {
  try {
    return new Date(iso).toLocaleTimeString(locale, {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

/* ============================================================ */
/* RetroactiveLogDrawer — global "Create day" entry              */
/* (sleep + mood + notes for any day, mirrors the History tab)   */
/* ============================================================ */

function RetroactiveLogDrawer({
  date,
  onOpenChange,
  onSaved,
}: {
  date: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation(["history"]);
  const open = date !== null;
  const loadLogbook = useServerFn(getAdminDailyLogbook);
  const saveLogbook = useServerFn(saveAdminDailyLogbook);

  const [entryDate, setEntryDate] = useState<string>(date ?? todayIso());
  const [sleepRating, setSleepRating] = useState<number | null>(null);
  const [moodRating, setMoodRating] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "saving" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!date) return;
    setEntryDate(date);
    let cancelled = false;
    setStatus("loading");
    setError(null);
    setSleepRating(null);
    setMoodRating(null);
    setNotes("");
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) throw new Error("admin-auth-required");
        const result = await loadLogbook({ data: { accessToken, entryDate: date } });
        if (cancelled) return;
        setSleepRating(result.entry.sleepRating);
        setMoodRating(result.entry.moodRating);
        setNotes(result.entry.notes ?? "");
        setStatus("idle");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "logbook-load-failed");
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  async function handleSave() {
    if (sleepRating === null || moodRating === null) {
      setError(t("history:timeline.retroactive.pickRating"));
      return;
    }
    try {
      setStatus("saving");
      setError(null);
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      await saveLogbook({
        data: { accessToken, entryDate, sleepRating, moodRating, notes },
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "logbook-save-failed");
      setStatus("error");
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <div className="mx-auto w-full max-w-xl">
          <DrawerHeader className="text-left">
            <DrawerTitle>{t("history:timeline.retroactive.title")}</DrawerTitle>
            <DrawerDescription>
              {t("history:timeline.retroactive.description")}
            </DrawerDescription>
          </DrawerHeader>

          <div className="flex flex-col gap-5 px-4 pb-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="retro-date" className="text-sm font-semibold text-muted-foreground">
                {t("history:timeline.retroactive.date")}
              </Label>
              <Input
                id="retro-date"
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                max={todayIso()}
                disabled={status === "saving"}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <RatingPicker
                label={t("history:timeline.retroactive.sleep")}
                value={sleepRating}
                onChange={setSleepRating}
                disabled={status === "loading" || status === "saving"}
              />
              <RatingPicker
                label={t("history:timeline.retroactive.mood")}
                value={moodRating}
                onChange={setMoodRating}
                disabled={status === "loading" || status === "saving"}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="retro-notes" className="text-sm font-semibold text-muted-foreground">
                {t("history:timeline.retroactive.notes")}
              </Label>
              <TextDrawerField
                value={notes}
                onChange={setNotes}
                title={t("history:timeline.retroactive.notes")}
                placeholder={t("history:timeline.retroactive.notesPlaceholder")}
                disabled={status === "loading" || status === "saving"}
                triggerClassName="min-h-[6rem] items-start"
              />
            </div>

            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>

          <DrawerFooter className="flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={status === "saving"}
            >
              {t("history:timeline.retroactive.cancel")}
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={
                status === "saving" ||
                status === "loading" ||
                sleepRating === null ||
                moodRating === null
              }
            >
              {status === "saving" ? t("history:timeline.retroactive.saving") : t("history:timeline.retroactive.save")}
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function RatingPicker({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number | null;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation(["history"]);
  return (
    <div className="flex flex-col gap-2">
      <Label className="text-sm font-semibold text-muted-foreground">{t("history:log.ratingLabel", { label })}</Label>
      <div className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onClick={() => onChange(n)}
            className={cn(
              "h-9 w-9 rounded-md border text-sm font-medium transition-colors",
              value === n
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:border-primary/40",
              disabled && "cursor-not-allowed opacity-50",
            )}
            aria-pressed={value === n}
            aria-label={t("history:log.ratingAria", { label, n })}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ============================================================ */
/* QuickAddDrawer — column-specific quick create                 */
/* ============================================================ */

function QuickAddDrawer({
  kind,
  dayDate,
  onOpenChange,
  onSaved,
}: {
  kind: CardKind | null;
  dayDate: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation(["history"]);
  const open = kind !== null && dayDate !== null;
  const columnLabel = kind ? t(`history:timeline.columnKind.${kind}`) : "";

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <div className="mx-auto w-full max-w-xl">
          <DrawerHeader className="text-left">
            <DrawerTitle>
              {kind ? t("history:timeline.quickAdd.addTo", { label: columnLabel }) : t("history:timeline.quickAdd.add")}
            </DrawerTitle>
            <DrawerDescription>
              {dayDate ? formatDateLong(dayDate, i18n.language) : ""}
            </DrawerDescription>
          </DrawerHeader>

          <div className="px-4 pb-4">
            {kind === "logbook" && dayDate && (
              <QuickLogbookForm
                dayDate={dayDate}
                onCancel={() => onOpenChange(false)}
                onSaved={onSaved}
              />
            )}
            {kind === "nutrition" && dayDate && (
              <QuickNutritionForm
                dayDate={dayDate}
                onCancel={() => onOpenChange(false)}
                onSaved={onSaved}
              />
            )}
            {kind === "document" && (
              <RouteHint
                label={t("history:timeline.columnKind.document")}
                description={t("history:timeline.quickAdd.hint.documents")}
                to="/admin/documents"
              />
            )}
            {kind === "health" && (
              <RouteHint
                label={t("history:timeline.columnKind.health")}
                description={t("history:timeline.quickAdd.hint.health")}
                to="/admin/timeline"
              />
            )}
            {kind === "plan" && (
              <RouteHint
                label={t("history:timeline.columnKind.plan")}
                description={t("history:timeline.quickAdd.hint.plan")}
                to="/admin/queue"
              />
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}




function formatDateLong(iso: string, locale?: string) {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function RouteHint({
  label,
  description,
  to,
}: {
  label: string;
  description: string;
  to: string;
}) {
  const { t } = useTranslation(["history"]);
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-dashed border-border bg-muted/30 p-4 text-sm">
      <p className="font-medium text-foreground">{label}</p>
      <p className="text-muted-foreground">{description}</p>
      <Button asChild size="sm" variant="outline" className="self-start">
        <a href={to}>{t("history:timeline.quickAdd.open", { label })}</a>
      </Button>
    </div>
  );
}

function QuickLogbookForm({
  dayDate,
  onCancel,
  onSaved,
}: {
  dayDate: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation(["history"]);
  const loadLogbook = useServerFn(getAdminDailyLogbook);
  const saveLogbook = useServerFn(saveAdminDailyLogbook);
  const [sleepRating, setSleepRating] = useState<number | null>(null);
  const [moodRating, setMoodRating] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "saving" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) throw new Error("admin-auth-required");
        const result = await loadLogbook({ data: { accessToken, entryDate: dayDate } });
        if (cancelled) return;
        setSleepRating(result.entry.sleepRating);
        setMoodRating(result.entry.moodRating);
        setNotes(result.entry.notes ?? "");
        setStatus("idle");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "logbook-load-failed");
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayDate]);

  async function handleSave() {
    if (sleepRating === null || moodRating === null) {
      setError(t("history:timeline.quickAdd.pickSleepMood"));
      return;
    }
    try {
      setStatus("saving");
      setError(null);
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      await saveLogbook({
        data: { accessToken, entryDate: dayDate, sleepRating, moodRating, notes },
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "logbook-save-failed");
      setStatus("error");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        <RatingPicker
          label={t("history:timeline.retroactive.sleep")}
          value={sleepRating}
          onChange={setSleepRating}
          disabled={status === "loading" || status === "saving"}
        />
        <RatingPicker
          label={t("history:timeline.retroactive.mood")}
          value={moodRating}
          onChange={setMoodRating}
          disabled={status === "loading" || status === "saving"}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="qa-notes" className="text-sm font-semibold text-muted-foreground">
          {t("history:timeline.retroactive.notes")}
        </Label>
        <TextDrawerField
          value={notes}
          onChange={setNotes}
          title={t("history:timeline.retroactive.notes")}
          placeholder={t("history:timeline.retroactive.notesPlaceholder")}
          disabled={status === "loading" || status === "saving"}
          triggerClassName="min-h-[6rem] items-start"
        />
      </div>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel} disabled={status === "saving"}>
          {t("history:timeline.retroactive.cancel")}
        </Button>
        <Button
          onClick={handleSave}
          disabled={status === "saving" || status === "loading"}
        >
          {status === "saving" ? t("history:timeline.retroactive.saving") : t("history:timeline.retroactive.save")}
        </Button>
      </div>
    </div>
  );
}

type NutritionTag = {
  id: string;
  tagKey: string;
  label: string;
  category: string | null;
};

function QuickNutritionForm({
  dayDate,
  onCancel,
  onSaved,
}: {
  dayDate: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation(["history"]);
  const loadNutrition = useServerFn(getAdminNutritionLogger);
  const saveNutrition = useServerFn(saveAdminNutritionLogger);
  const [tags, setTags] = useState<NutritionTag[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) throw new Error("admin-auth-required");
        const result = await loadNutrition({ data: { accessToken, logDate: dayDate } });
        if (cancelled) return;
        setTags(result.tags);
        setSelected(new Set(result.today.tagKeys));
        setStatus("idle");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "nutrition-load-failed");
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayDate]);

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function handleSave() {
    try {
      setStatus("saving");
      setError(null);
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      await saveNutrition({
        data: { accessToken, logDate: dayDate, tagKeys: Array.from(selected) },
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "nutrition-save-failed");
      setStatus("error");
    }
  }

  const grouped = useMemo(() => {
    const map = new Map<string, NutritionTag[]>();
    for (const tag of tags) {
      const cat = tag.category ?? t("history:timeline.quickAdd.otherCategory");
      const arr = map.get(cat) ?? [];
      arr.push(tag);
      map.set(cat, arr);
    }
    return Array.from(map.entries());
  }, [tags, t]);

  return (
    <div className="flex flex-col gap-4">
      {status === "loading" && (
        <p className="text-sm text-muted-foreground">{t("history:timeline.quickAdd.loadingMeals")}</p>
      )}
      {status !== "loading" && (
        <div className="flex max-h-[50vh] flex-col gap-3 overflow-y-auto pr-1">
          {grouped.map(([cat, items]) => (
            <div key={cat} className="flex flex-col gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {cat}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {items.map((tag) => {
                  const on = selected.has(tag.tagKey);
                  return (
                    <button
                      key={tag.tagKey}
                      type="button"
                      onClick={() => toggle(tag.tagKey)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                        on
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:border-primary/40",
                      )}
                      aria-pressed={on}
                    >
                      {tag.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel} disabled={status === "saving"}>
          {t("history:timeline.retroactive.cancel")}
        </Button>
        <Button
          onClick={handleSave}
          disabled={status === "saving" || status === "loading"}
        >
          {status === "saving" ? t("history:timeline.retroactive.saving") : t("history:timeline.quickAdd.saveMealTags")}
        </Button>
      </div>
    </div>
  );
}

/* Epic 9.13 — FutureSection removed; future days now render inline in the
 * unified timeline list. To-Dos render inside the DailyDrawer's Documents
 * column with dual-anchored cards. */

/* ============================================================ */
/* Phase 8.6 — Predictive Banner                                 */
/* ============================================================ */

type RiskBand = "low" | "moderate" | "elevated" | "high";

type RiskSignal = {
  riskScore: number;
  band: RiskBand;
  drivers: string[];
  sampleSize: number;
  asOf: string;
};

const RISK_LABEL: Record<RiskBand, string> = {
  low: "Calm signals",
  moderate: "Watchful",
  elevated: "Elevated risk",
  high: "High risk — slow down",
};

const RISK_TONE: Record<
  RiskBand,
  { wrapper: string; chip: string; bar: string }
> = {
  low: {
    wrapper: "border-emerald-500/30 bg-emerald-500/5",
    chip: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    bar: "bg-emerald-500/70",
  },
  moderate: {
    wrapper: "border-amber-400/30 bg-amber-400/5",
    chip: "bg-amber-400/15 text-amber-700 dark:text-amber-300",
    bar: "bg-amber-500/70",
  },
  elevated: {
    wrapper: "border-orange-500/40 bg-orange-500/5",
    chip: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
    bar: "bg-orange-500/80",
  },
  high: {
    wrapper: "border-destructive/50 bg-destructive/5",
    chip: "bg-destructive/15 text-destructive",
    bar: "bg-destructive",
  },
};

/* ============================================================ */
/* Compact icon-only action button + Info drawer                 */
/* ============================================================ */

function IconActionButton({
  onClick,
  label,
  ariaLabel,
  children,
  pressed = false,
  primary = false,
}: {
  onClick: () => void;
  label: string;
  ariaLabel?: string;
  children: ReactNode;
  pressed?: boolean;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel ?? label}
      aria-pressed={pressed || undefined}
      title={label}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-full border transition-colors",
        primary
          ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
          : pressed
            ? "border-foreground bg-foreground text-background"
            : "border-border bg-card text-foreground hover:bg-muted/40",
      )}
    >
      {children}
    </button>
  );
}

function TimelineInfoDrawer({
  open,
  onOpenChange,
  subtitle,
  riskSignal,
  riskLoading,
  onRetryRisk,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subtitle: ReactNode;
  riskSignal: RiskSignal | null;
  riskLoading: boolean;
  onRetryRisk: () => void;
}) {
  const { t } = useTranslation(["history"]);
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[85vh]">
        <DrawerHeader className="px-4 sm:px-6">
          <DrawerTitle>{t("history:timeline.title")}</DrawerTitle>
          <DrawerDescription className="text-sm text-muted-foreground">
            {subtitle}
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4 sm:px-6">
          <PredictiveBannerInline
            signal={riskSignal}
            loading={riskLoading}
            onRetry={onRetryRisk}
          />
        </div>
        <DrawerFooter className="px-4 pt-2 sm:px-6">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("history:close", { defaultValue: "Close" })}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}


function PredictiveBannerInline({
  signal,
  loading,
  onRetry,
}: {
  signal: RiskSignal | null;
  loading: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation(["history"]);
  const status: "loading" | "idle" | "error" = loading ? "loading" : signal ? "idle" : "error";



  if (status === "loading") {
    return (
      <div className="rounded-2xl border border-border bg-card/40 p-4 text-xs text-muted-foreground">
        {t("history:timeline.predictive.loading")}
      </div>
    );
  }
  if (status === "error" || !signal) {
    return (
      <div className="rounded-2xl border border-border bg-card/40 p-4 text-xs text-muted-foreground">
        {t("history:timeline.predictive.unavailable")}{" "}
        <button onClick={onRetry} className="underline">
          {t("history:timeline.predictive.retry")}
        </button>
      </div>
    );
  }

  const tone = RISK_TONE[signal.band];
  const pct = Math.round(signal.riskScore * 100);

  return (
    <section
      aria-label={t("history:timeline.predictive.ariaForecast")}
      className={cn("rounded-2xl border-2 p-4", tone.wrapper)}
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert
            className={cn(
              "h-4 w-4",
              signal.band === "high" || signal.band === "elevated"
                ? "text-destructive"
                : "text-muted-foreground",
            )}
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold tracking-wide">
            {t("history:timeline.predictive.forecast")}
            <span
              className={cn(
                "ml-2 rounded-full px-2 py-0.5 text-xs font-medium",
                tone.chip,
              )}
            >
              {t(`history:timeline.predictive.band.${signal.band}`)} · {pct}%
            </span>
          </h3>
        </div>
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
          {t("history:timeline.predictive.sampled", { count: signal.sampleSize })}
        </span>
      </header>

      {/* Risk bar */}
      <div
        className="mb-3 h-2 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={t("history:timeline.predictive.ariaRisk", { pct })}
      >
        <div
          className={cn("h-full transition-all", tone.bar)}
          style={{ width: `${pct}%` }}
        />
      </div>

      {signal.drivers.length === 0 ? (
        <p className="text-xs italic text-muted-foreground">
          {t("history:timeline.predictive.noStressors")}
        </p>
      ) : (
        <ul className="grid gap-1.5 text-xs sm:grid-cols-2">
          {signal.drivers.map((d) => (
            <li
              key={d}
              className="flex items-start gap-2 rounded-lg border border-border/60 bg-background/40 px-2 py-1.5"
            >
              <span aria-hidden="true" className="mt-1 text-muted-foreground">
                •
              </span>
              <span className="leading-snug">{d}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* Phase 8.6 CSV button retired in Phase 6 — replaced by TimelineExportMenu. */

