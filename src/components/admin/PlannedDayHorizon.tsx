import { useServerFn } from "@tanstack/react-start";
import { Lock, LockOpen, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DayTypePicker, type DayType } from "@/components/admin/DayTypePicker";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { DAY_SEGMENT_LABELS, normalizeDaySegment } from "@/lib/planner/daySegments";
import {
  getPlannedDayRangeFn,
  setPlannedDayLockFn,
  setPlannedDayTypeFn,
} from "@/server/plannerSync.functions";
import {
  aiFillGapsFn,
  ensureBackboneBeforeAiFn,
} from "@/server/dayPlanCore.functions";
import { getFamilySettings } from "@/server/familySettings.functions";

type PlannedItem = {
  id: string;
  position: number;
  day_segment: string;
  start_time: string | null;
  end_time: string | null;
  label: string;
  symbol: string | null;
  is_locked: boolean;
  source: string;
  ai_rationale?: string | null;
};
type PlannedDay = {
  day: {
    id: string;
    plan_date: string;
    status: string;
    is_locked: boolean;
    source: string;
    generated_at: string | null;
    day_type?: DayType | null;
  };
  items: PlannedItem[];
};

function isoDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

const DAYS = [
  { key: "today", labelKey: "horizon.tabs.today", offset: 0 },
  { key: "tomorrow", labelKey: "horizon.tabs.tomorrow", offset: 1 },
  { key: "day2", labelKey: "horizon.tabs.day2", offset: 2 },
] as const;

export function PlannedDayHorizon({
  onActiveDaysChange,
}: {
  onActiveDaysChange?: (datesWithPlan: Set<string>) => void;
}) {
  const { t } = useTranslation(["planner"]);
  const list = useServerFn(getPlannedDayRangeFn);
  const setLock = useServerFn(setPlannedDayLockFn);
  const setDayType = useServerFn(setPlannedDayTypeFn);
  const ensureBackbone = useServerFn(ensureBackboneBeforeAiFn);
  const aiFillGaps = useServerFn(aiFillGapsFn);
  const loadFamilySettings = useServerFn(getFamilySettings);

  const [data, setData] = useState<Map<string, PlannedDay | null>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<string>("today");
  const [aiAutofillEnabled, setAiAutofillEnabled] = useState(false);

  const dates = useMemo(() => DAYS.map((d) => isoDate(d.offset)), []);

  const refresh = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const rows = (await list({
        data: { accessToken, fromDate: dates[0], toDate: dates[2] },
      })) as PlannedDay[];
      const next = new Map<string, PlannedDay | null>();
      for (const d of dates) next.set(d, null);
      for (const row of rows) next.set(row.day.plan_date, row);
      setData(next);
      const activeDates = new Set<string>();
      for (const [date, row] of next) {
        if (row && row.items.length > 0) activeDates.add(date);
      }
      onActiveDaysChange?.(activeDates);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("planner:horizon.toast.loadFailed"));
    }
  }, [list, dates, onActiveDaysChange, t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const s = await loadFamilySettings({ data: { accessToken } });
        if (!cancelled) setAiAutofillEnabled(Boolean(s.aiAutofillEnabled));
      } catch (err) {
        console.error("[PlannedDayHorizon] settings load failed", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadFamilySettings]);

  async function handleDayTypeChange(planDate: string, next: DayType) {
    setBusy(planDate);
    const tid = toast.loading(t("planner:horizon.toast.switchingDayType"));
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      // 1. Persist the manual tag override.
      await setDayType({ data: { accessToken, planDate, dayType: next } });
      // 2. Deterministic resolve+apply: backbone picks the template that
      //    matches (weekday, dayType) and lays it down. No AI.
      const result = (await ensureBackbone({ data: { accessToken, planDate } })) as {
        ok: boolean;
        appliedTemplateId: string | null;
      };
      if (result.appliedTemplateId) {
        toast.success(t("planner:horizon.toast.templateApplied"), { id: tid });
      } else {
        toast.success(t("planner:horizon.toast.dayTypeUpdatedNoTemplate"), { id: tid });
      }
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("planner:horizon.toast.updateFailed"), {
        id: tid,
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleAiFillGaps(planDate: string) {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) throw new Error("admin-auth-required");
    await aiFillGaps({ data: { accessToken, planDate } });
    await refresh();
  }

  async function handleToggleLock(planDate: string, currentlyLocked: boolean) {
    setBusy(planDate);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("admin-auth-required");
      await setLock({ data: { accessToken, planDate, isLocked: !currentlyLocked } });
      toast.success(
        !currentlyLocked
          ? t("planner:horizon.toast.dayLocked")
          : t("planner:horizon.toast.dayUnlocked"),
      );
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("planner:horizon.toast.lockFailed"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Tabs value={tab} onValueChange={setTab} className="w-full">
      <TabsList className="grid w-full grid-cols-3">
        {DAYS.map((d) => (
          <TabsTrigger key={d.key} value={d.key}>
            {t(`planner:${d.labelKey}` as const)}
          </TabsTrigger>
        ))}
      </TabsList>
      {DAYS.map((d, idx) => {
        const planDate = dates[idx];
        const row = data.get(planDate) ?? null;
        return (
          <TabsContent key={d.key} value={d.key} className="mt-3">
            <DayPanel
              planDate={planDate}
              label={t(`planner:${d.labelKey}` as const)}
              row={row}
              busy={busy === planDate}
              aiAutofillEnabled={aiAutofillEnabled}
              onDayTypeChange={(next) => void handleDayTypeChange(planDate, next)}
              onAiFillGaps={() => handleAiFillGaps(planDate)}
              onToggleLock={() =>
                void handleToggleLock(planDate, row?.day.is_locked ?? false)
              }
            />
          </TabsContent>
        );
      })}
    </Tabs>
  );
}

function DayPanel({
  planDate,
  label,
  row,
  busy,
  aiAutofillEnabled,
  onDayTypeChange,
  onAiFillGaps,
  onToggleLock,
}: {
  planDate: string;
  label: string;
  row: PlannedDay | null;
  busy: boolean;
  aiAutofillEnabled: boolean;
  onDayTypeChange: (next: DayType) => void;
  onAiFillGaps: () => Promise<void>;
  onToggleLock: () => void;
}) {
  const { t } = useTranslation(["planner"]);
  const locked = row?.day.is_locked ?? false;
  const items = row?.items ?? [];
  const dayType: DayType = (row?.day.day_type as DayType | undefined) ?? "standard";

  const grouped = useMemo(() => {
    const map = new Map<string, PlannedItem[]>();
    for (const it of items) {
      const seg = normalizeDaySegment(it.day_segment);
      const arr = map.get(seg) ?? [];
      arr.push(it);
      map.set(seg, arr);
    }
    return map;
  }, [items]);

  return (
    <div className="rounded-2xl border border-border bg-card p-3 text-card-foreground">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">
            {label} · <span className="text-muted-foreground">{planDate}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {row
              ? t("planner:horizon.summary.withItems", {
                  count: items.length,
                  status: row.day.status,
                })
              : t("planner:horizon.summary.empty")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={locked ? "default" : "outline"}
            onClick={onToggleLock}
            disabled={busy || !row}
            className="gap-1.5"
            aria-label={locked ? t("planner:horizon.locked") : t("planner:horizon.unlocked")}
          >
            {locked ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
            {locked ? t("planner:horizon.locked") : t("planner:horizon.unlocked")}
          </Button>
          <AsyncButton
            size="sm"
            disabled={busy || locked || !aiAutofillEnabled}
            onClick={onAiFillGaps}
            errorToast={(err) =>
              err instanceof Error ? err.message : t("planner:horizon.toast.aiFillFailed")
            }
            className="gap-1.5"
            aria-label={t("planner:horizon.aiFillGaps")}
            title={
              aiAutofillEnabled
                ? undefined
                : t("planner:horizon.aiFillDisabled")
            }
          >
            <Sparkles className="h-4 w-4" />
            {t("planner:horizon.aiFillGaps")}
          </AsyncButton>
        </div>
      </div>

      <div className="mb-3">
        <DayTypePicker
          value={dayType}
          onChange={onDayTypeChange}
          size="sm"
          disabled={busy || locked}
        />
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg bg-muted/40 p-6 text-center text-sm text-muted-foreground">
          {t("planner:horizon.noItems", { label: label.toLowerCase() })}
        </p>
      ) : (
        <div className="space-y-3">
          {Array.from(grouped.entries()).map(([seg, segItems]) => (
            <div key={seg}>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {DAY_SEGMENT_LABELS[seg as keyof typeof DAY_SEGMENT_LABELS] ?? seg}
              </p>
              <ul className="space-y-1">
                {segItems.map((it) => (
                  <li
                    key={it.id}
                    className="flex items-start gap-2 rounded-lg border border-border bg-background px-2 py-1.5 text-sm"
                  >
                    <span aria-hidden className="mt-0.5">
                      {it.symbol || "□"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{it.label}</p>
                      {(it.start_time || it.end_time) && (
                        <p className="text-[11px] text-muted-foreground">
                          {it.start_time?.slice(0, 5) ?? "—"}
                          {it.end_time ? ` – ${it.end_time.slice(0, 5)}` : ""}
                          {it.source !== "ai" ? ` · ${it.source}` : ""}
                        </p>
                      )}
                    </div>
                    {it.is_locked ? (
                      <Lock className="mt-1 h-3 w-3 text-muted-foreground" />
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
