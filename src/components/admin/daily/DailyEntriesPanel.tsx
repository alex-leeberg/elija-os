/**
 * DailyEntriesPanel — Step 4/5 wiring of the new admin/daily/* cards.
 *
 * Provides:
 *   - useDailyEntries(dayDate)        shared fetcher + mutation helpers
 *   - <LogbookEntriesPanel/>          renders Sleep/Mood/Notes/Bowel cards
 *   - <NutritionEntriesPanel/>        renders the per-item NutritionTagPicker
 *   - <AllAtOnceDrawer/>              "Enter daily data" omnibus drawer
 *
 * All mutations honor the SaveFeedbackBadge state machine
 * (idle → saving → bear → done).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Activity, Moon, NotebookPen, Smile } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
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
import { cn } from "@/lib/utils";
import {
  archiveDailyEntryFn,
  createNutritionTagFn,
  listDayEntriesFn,
  upsertMetricEntryFn,
  upsertNutritionEntryFn,
} from "@/server/dailyMetrics.functions";
import { getAdminNutritionLogger } from "@/server/adminDaily.functions";

import {
  MetricCardMood,
  MetricCardSleep,
} from "./MetricCards";
import { MetricCardNotes } from "./MetricCardNotes";
import { BowelDrawerCard } from "./BowelDrawerCard";
import { NutritionTagPicker, type NutritionTagOption } from "./NutritionTagPicker";
import type { SaveFeedbackState } from "./SaveFeedbackBadge";
import type { StackEntry } from "./EntryStackList";
import { MetricRatingCard } from "./MetricRatingCard";

type MetricKind = "sleep" | "mood" | "notes" | "bowel";

type DayEntries = Awaited<ReturnType<typeof listDayEntriesFn>>;

async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("admin-auth-required");
  return token;
}

/* ------------------------------------------------------------------ */
/* Shared hook                                                         */
/* ------------------------------------------------------------------ */

export function useDailyEntries(
  dayDate: string | null,
  opts: { includeArchived?: boolean } = {},
) {
  const includeArchived = opts.includeArchived === true;
  const listFn = useServerFn(listDayEntriesFn);
  const upsertMetric = useServerFn(upsertMetricEntryFn);
  const upsertNutrition = useServerFn(upsertNutritionEntryFn);
  const archiveFn = useServerFn(archiveDailyEntryFn);

  const [data, setData] = useState<DayEntries | null>(null);
  const [feedback, setFeedback] = useState<Partial<Record<string, SaveFeedbackState>>>({});

  const reload = useCallback(async () => {
    if (!dayDate) return;
    try {
      const accessToken = await getAccessToken();
      const result = await listFn({
        data: { accessToken, entryDate: dayDate, includeArchived },
      });
      setData(result);
    } catch (err) {
      console.error("[daily-entries] load failed", err);
    }
  }, [dayDate, listFn, includeArchived]);

  useEffect(() => {
    if (dayDate) void reload();
    else setData(null);
  }, [dayDate, reload]);

  function setFb(key: string, state: SaveFeedbackState) {
    setFeedback((cur) => ({ ...cur, [key]: state }));
  }

  const saveMetric = useCallback(
    async (
      kind: MetricKind,
      payload: { valueNumeric?: number | null; valueText?: string | null },
    ) => {
      if (!dayDate) return;
      const key = `metric:${kind}`;
      setFb(key, "saving");
      try {
        const accessToken = await getAccessToken();
        await upsertMetric({
          data: {
            accessToken,
            entryDate: dayDate,
            metricKind: kind,
            valueNumeric: payload.valueNumeric ?? null,
            valueText: payload.valueText ?? null,
          },
        });
        setFb(key, "bear");
        void reload();
      } catch (err) {
        console.error("[daily-entries] metric save failed", err);
        setFb(key, "error");
      }
    },
    [dayDate, reload, upsertMetric],
  );

  const addNutrition = useCallback(
    async (input: { tagKey: string; amount: number | null; unit: string | null }) => {
      if (!dayDate) return;
      const key = "nutrition";
      setFb(key, "saving");
      try {
        const accessToken = await getAccessToken();
        await upsertNutrition({
          data: {
            accessToken,
            logDate: dayDate,
            tagKey: input.tagKey,
            amount: input.amount,
            unit: input.unit,
          },
        });
        setFb(key, "bear");
        void reload();
      } catch (err) {
        console.error("[daily-entries] nutrition save failed", err);
        setFb(key, "error");
      }
    },
    [dayDate, reload, upsertNutrition],
  );

  const archiveEntry = useCallback(
    async (
      table: "daily_metric_entries" | "nutrition_log_entries" | "health_observations",
      entryId: string,
      archive = true,
    ) => {
      try {
        const accessToken = await getAccessToken();
        await archiveFn({ data: { accessToken, entryId, table, archive } });
        void reload();
      } catch (err) {
        console.error("[daily-entries] archive failed", err);
      }
    },
    [archiveFn, reload],
  );

  return {
    data,
    feedback,
    setFeedback: setFb,
    saveMetric,
    addNutrition,
    archiveEntry,
    reload,
  };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

type EntriesShape = NonNullable<DayEntries>;

function viewerEntry(d: EntriesShape | null, kind: MetricKind) {
  if (!d) return null;
  return d.metricEntries.find((e) => e.metricKind === kind && e.createdBy === d.viewerUserId) ?? null;
}

function otherEntries(d: EntriesShape | null, kind: MetricKind): StackEntry[] {
  if (!d) return [];
  return d.metricEntries
    .filter((e) => e.metricKind === kind && e.createdBy !== d.viewerUserId)
    .map((e) => ({
      id: e.id,
      createdBy: e.createdBy,
      createdByName: e.createdByName,
      summary:
        kind === "notes"
          ? e.valueText ?? "(empty)"
          : `${e.valueNumeric ?? "—"}/5`,
    }));
}

function viewerName(d: EntriesShape | null) {
  if (!d) return null;
  const own = d.metricEntries.find((e) => e.createdBy === d.viewerUserId);
  return own?.createdByName ?? null;
}

/* ------------------------------------------------------------------ */
/* Logbook column                                                      */
/* ------------------------------------------------------------------ */

export function LogbookEntriesPanel({
  hook,
  dayDate,
}: {
  hook: ReturnType<typeof useDailyEntries>;
  dayDate?: string | null;
}) {
  const { data, feedback, setFeedback, saveMetric, addNutrition, archiveEntry } = hook;
  const vName = viewerName(data);

  function bind(kind: MetricKind) {
    const own = viewerEntry(data, kind);
    const others = otherEntries(data, kind);
    const agg = data?.aggregates[kind] ?? { count: 0, avg: null };
    return {
      otherEntries: others,
      avg: agg.avg,
      totalCount: agg.count,
      feedbackState: (feedback[`metric:${kind}`] ?? "idle") as SaveFeedbackState,
      viewerName: vName,
      onBearHoldComplete: () => setFeedback(`metric:${kind}`, "done"),
      ownEntry: own,
    };
  }

  const sleep = bind("sleep");
  const mood = bind("mood");
  const notes = bind("notes");
  

  return (
    <div className="flex flex-col gap-3">
      <MetricCardSleep
        ownValue={sleep.ownEntry?.valueNumeric ?? null}
        otherEntries={sleep.otherEntries}
        avg={sleep.avg}
        totalCount={sleep.totalCount}
        feedbackState={sleep.feedbackState}
        viewerName={sleep.viewerName}
        onSelect={(v) => void saveMetric("sleep", { valueNumeric: v })}
        onBearHoldComplete={sleep.onBearHoldComplete}
        onArchive={
          sleep.ownEntry
            ? () => void archiveEntry("daily_metric_entries", sleep.ownEntry!.id)
            : undefined
        }
      />
      <MetricCardMood
        ownValue={mood.ownEntry?.valueNumeric ?? null}
        otherEntries={mood.otherEntries}
        avg={mood.avg}
        totalCount={mood.totalCount}
        feedbackState={mood.feedbackState}
        viewerName={mood.viewerName}
        onSelect={(v) => void saveMetric("mood", { valueNumeric: v })}
        onBearHoldComplete={mood.onBearHoldComplete}
        onArchive={
          mood.ownEntry
            ? () => void archiveEntry("daily_metric_entries", mood.ownEntry!.id)
            : undefined
        }
      />
      <MetricCardNotes
        ownValue={notes.ownEntry?.valueText ?? null}
        otherEntries={notes.otherEntries}
        feedbackState={notes.feedbackState}
        viewerName={notes.viewerName}
        onSave={(text: string) => void saveMetric("notes", { valueText: text })}
        onBearHoldComplete={notes.onBearHoldComplete}
        onArchive={
          notes.ownEntry
            ? () => void archiveEntry("daily_metric_entries", notes.ownEntry!.id)
            : undefined
        }
      />
      <BowelDrawerCard dayDate={dayDate ?? null} />

    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Nutrition column                                                    */
/* ------------------------------------------------------------------ */

export function NutritionEntriesPanel({
  hook,
  dayDate,
}: {
  hook: ReturnType<typeof useDailyEntries>;
  dayDate: string;
}) {
  const { data, feedback, setFeedback, addNutrition, archiveEntry } = hook;
  const getNutrition = useServerFn(getAdminNutritionLogger);
  const createCustomTag = useServerFn(createNutritionTagFn);
  const [tags, setTags] = useState<NutritionTagOption[]>([]);
  const [tagsTick, setTagsTick] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const accessToken = await getAccessToken();
        const res = await getNutrition({ data: { accessToken, logDate: dayDate } });
        if (!alive) return;
        setTags(
          res.tags.map((t: any) => ({
            id: t.id,
            tagKey: t.tagKey,
            label: t.label,
            category: t.category,
            defaultUnit: t.defaultUnit ?? null,
          })),
        );
      } catch (err) {
        console.error("[daily-entries] nutrition tags load failed", err);
      }
    })();
    return () => {
      alive = false;
    };
  }, [dayDate, getNutrition, tagsTick]);

  const labelMap = useMemo(() => {
    const m = new Map<string, string>();
    tags.forEach((t) => m.set(t.tagKey, t.label));
    return m;
  }, [tags]);

  const logged = (data?.nutritionEntries ?? []).map((e) => ({
    id: e.id,
    tagKey: e.tagKey,
    label: labelMap.get(e.tagKey) ?? e.tagKey,
    amount: e.amount,
    unit: e.unit,
    createdBy: e.createdBy,
    createdByName: e.createdByName,
    isOwn: e.createdBy === data?.viewerUserId,
  }));

  return (
    <NutritionTagPicker
      tags={tags}
      loggedEntries={logged}
      feedbackState={(feedback["nutrition"] ?? "idle") as SaveFeedbackState}
      viewerName={viewerName(data)}
      onAdd={(input) => void addNutrition(input)}
      onRemove={(entryId) => void archiveEntry("nutrition_log_entries", entryId)}
      onCreateCustomTag={async (input) => {
        try {
          const accessToken = await getAccessToken();
          await createCustomTag({ data: { accessToken, ...input } });
          setTagsTick((n) => n + 1);
        } catch (err) {
          console.error("[daily-entries] create custom tag failed", err);
          throw err;
        }
      }}
      onBearHoldComplete={() => setFeedback("nutrition", "done")}
    />
  );
}

/* ------------------------------------------------------------------ */
/* AllAtOnceDrawer — "Enter daily data"                                */
/* ------------------------------------------------------------------ */

export function EnterDailyDataButton({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  const { t } = useTranslation("history");
  return (
    <Button
      type="button"
      onClick={onClick}
      className={cn("h-10 gap-1.5", className)}
    >
      <NotebookPen className="h-4 w-4" aria-hidden />
      {t("timeline.dailyData.buttonLabel")}
    </Button>
  );
}

export function AllAtOnceDrawer({
  open,
  dayDate,
  hook,
  onOpenChange,
}: {
  open: boolean;
  dayDate: string | null;
  hook: ReturnType<typeof useDailyEntries>;
  onOpenChange: (open: boolean) => void;
}) {
  const { data, feedback, setFeedback, saveMetric, addNutrition } = hook;
  const { t } = useTranslation("history");
  const vName = viewerName(data);
  const getNutrition = useServerFn(getAdminNutritionLogger);
  const [tags, setTags] = useState<NutritionTagOption[]>([]);

  // Load nutrition tags when drawer opens
  useEffect(() => {
    if (!open || !dayDate) return;
    let alive = true;
    (async () => {
      try {
        const accessToken = await getAccessToken();
        const res = await getNutrition({ data: { accessToken, logDate: dayDate } });
        if (!alive) return;
        setTags(
          res.tags.map((t: any) => ({
            id: t.id,
            tagKey: t.tagKey,
            label: t.label,
            category: t.category,
            defaultUnit: t.defaultUnit ?? null,
          })),
        );
      } catch (err) {
        console.error("[all-at-once] nutrition tags load failed", err);
      }
    })();
    return () => {
      alive = false;
    };
  }, [open, dayDate, getNutrition]);

  // Auto-save Notes on debounce (800 ms after typing stops).
  const ownNotesEntry = viewerEntry(data, "notes");
  const [notesDraft, setNotesDraft] = useState(ownNotesEntry?.valueText ?? "");
  const lastSavedRef = useRef<string>(ownNotesEntry?.valueText ?? "");

  useEffect(() => {
    if (open) {
      setNotesDraft(ownNotesEntry?.valueText ?? "");
      lastSavedRef.current = ownNotesEntry?.valueText ?? "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dayDate]);

  useEffect(() => {
    if (!open) return;
    const trimmed = notesDraft.trim();
    if (trimmed === (lastSavedRef.current ?? "").trim()) return;
    const id = window.setTimeout(() => {
      lastSavedRef.current = trimmed;
      void saveMetric("notes", { valueText: trimmed || null });
    }, 800);
    return () => window.clearTimeout(id);
  }, [notesDraft, open, saveMetric]);

  const labelMap = useMemo(() => {
    const m = new Map<string, string>();
    tags.forEach((t) => m.set(t.tagKey, t.label));
    return m;
  }, [tags]);

  const loggedNutrition = (data?.nutritionEntries ?? []).map((e) => ({
    id: e.id,
    tagKey: e.tagKey,
    label: labelMap.get(e.tagKey) ?? e.tagKey,
    amount: e.amount,
    unit: e.unit,
    createdBy: e.createdBy,
    createdByName: e.createdByName,
    isOwn: e.createdBy === data?.viewerUserId,
  }));

  function chipRow(
    kind: "sleep" | "mood" | "bowel",
    title: string,
    icon: React.ReactNode,
  ) {
    const own = viewerEntry(data, kind);
    const others = otherEntries(data, kind);
    const agg = data?.aggregates[kind] ?? { count: 0, avg: null };
    return (
      <MetricRatingCard
        title={title}
        icon={icon}
        ownValue={own?.valueNumeric ?? null}
        otherEntries={others}
        avg={agg.avg}
        totalCount={agg.count}
        feedbackState={(feedback[`metric:${kind}`] ?? "idle") as SaveFeedbackState}
        viewerName={vName}
        onSelect={(v) => void saveMetric(kind, { valueNumeric: v })}
        onBearHoldComplete={() => setFeedback(`metric:${kind}`, "done")}
        onArchive={
          own ? () => void hook.archiveEntry("daily_metric_entries", own.id) : undefined
        }
      />
    );
  }

  const notesState = (feedback["metric:notes"] ?? "idle") as SaveFeedbackState;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader className="px-4 pb-2 pt-2 sm:px-6">
          <DrawerTitle>{t("timeline.dailyData.drawerTitle")}</DrawerTitle>
          <DrawerDescription>
            {t("timeline.dailyData.drawerDescription")}
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6">
          {chipRow("sleep", t("timeline.dailyData.sleep"), <Moon className="h-4 w-4" aria-hidden />)}
          {chipRow("mood", t("timeline.dailyData.mood"), <Smile className="h-4 w-4" aria-hidden />)}
          {chipRow("bowel", t("timeline.dailyData.bowel"), <Activity className="h-4 w-4" aria-hidden />)}

          <section className="rounded-2xl border border-border glass-slate p-4 shadow-sm">
            <header className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <NotebookPen className="h-4 w-4" aria-hidden /> {t("timeline.dailyData.notes")}
              </h3>
              <span
                className="text-sm uppercase tracking-wide text-muted-foreground"
                aria-live="polite"
              >
                {notesState === "saving"
                  ? t("timeline.dailyData.saving")
                  : notesState === "bear"
                    ? t("timeline.dailyData.saved")
                    : notesState === "done"
                      ? t("timeline.dailyData.saved")
                      : t("timeline.dailyData.autoSaves")}
              </span>
            </header>
            <TextDrawerField
              value={notesDraft}
              onChange={(next) => setNotesDraft(next.slice(0, 2000))}
              title={t("timeline.dailyData.notes")}
              placeholder={t("timeline.dailyData.notesPlaceholder")}
              maxLength={2000}
              triggerClassName="min-h-[7rem] items-start"
            />
          </section>

          <NutritionTagPicker
            tags={tags}
            loggedEntries={loggedNutrition}
            feedbackState={(feedback["nutrition"] ?? "idle") as SaveFeedbackState}
            viewerName={vName}
            onAdd={(input) => void hook.addNutrition(input)}
            onRemove={(entryId) => void hook.archiveEntry("nutrition_log_entries", entryId)}
            onBearHoldComplete={() => setFeedback("nutrition", "done")}
          />
        </div>

        <DrawerFooter className="px-4 pt-2 sm:px-6">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("timeline.dailyData.done")}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
