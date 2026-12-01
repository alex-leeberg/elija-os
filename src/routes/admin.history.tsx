import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Bot,
  MessageSquareText,
  Sparkles,
  Stethoscope,
  Utensils,
  Activity,
  NotebookPen,
  CheckCircle2,
  Plus,
  Eye,
  LoaderCircle,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { listFamilyEventsFn } from "@/server/history.functions";
import { getAdminDailyLogbook, saveAdminDailyLogbook } from "@/server/adminDaily.functions";
import { getDailyReadinessFn } from "@/server/dailyReadiness.functions";
import type { DailyReadinessRow } from "@/server/dailyReadiness.server";
import type { FamilyEventRow, FamilyEventSeverity } from "@/server/history.server";
import { cn } from "@/lib/utils";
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
import { Label } from "@/components/ui/label";
import { DailyDrawer, type DailyDrawerDay } from "@/components/admin/timeline/DailyDrawer";
import { resolveDailyDrawerDay } from "@elija-os/core/dayFeed/dailyDrawerDay";
import { listTimelineDaysFn } from "@/server/lifeTimeline.functions";
import { useLocalizedContent } from "@/lib/i18n/useLocalizedContent";

export const Route = createFileRoute("/admin/history")({
  head: () => ({
    meta: [
      { title: "History — ElijaOS Admin" },
      {
        name: "description",
        content: "Unified family event timeline: completions, notes, nutrition, AI proposals, SMS.",
      },
    ],
  }),
  component: AdminHistory,
});

const PAGE_SIZE = 50;

type DayBucket = {
  key: string;
  label: string;
  events: FamilyEventRow[];
};

function bucketByDay(
  events: FamilyEventRow[],
  labels: { today: string; yesterday: string },
): DayBucket[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = isoDayKey(today);
  const yesterdayKey = isoDayKey(new Date(today.getTime() - 86400000));

  const buckets = new Map<string, FamilyEventRow[]>();
  for (const event of events) {
    const d = new Date(event.occurredAt);
    const key = isoDayKey(d);
    const list = buckets.get(key) ?? [];
    list.push(event);
    buckets.set(key, list);
  }

  return Array.from(buckets.entries()).map(([key, dayEvents]) => {
    let label: string;
    if (key === todayKey) label = labels.today;
    else if (key === yesterdayKey) label = labels.yesterday;
    else {
      const d = new Date(`${key}T12:00:00`);
      label = d.toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
      });
    }
    return { key, label, events: dayEvents };
  });
}

function isoDayKey(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function severityClasses(severity: FamilyEventSeverity) {
  switch (severity) {
    case "alert":
      return "border-destructive/40 bg-destructive/5 text-destructive";
    case "notable":
      return "border-primary/30 bg-primary/5 text-primary";
    default:
      return "border-border bg-card text-muted-foreground";
  }
}

function eventIcon(eventType: string) {
  if (eventType.startsWith("planner_completion")) return CheckCircle2;
  if (eventType.startsWith("logbook")) return NotebookPen;
  if (eventType.startsWith("nutrition")) return Utensils;
  if (eventType.startsWith("ai_proposal") || eventType.startsWith("ai_")) return Sparkles;
  if (eventType.startsWith("sms")) return MessageSquareText;
  if (eventType.startsWith("health") || eventType.startsWith("medical")) return Stethoscope;
  if (eventType.startsWith("alert") || eventType.startsWith("error")) return AlertTriangle;
  if (eventType.startsWith("orchestrator") || eventType.startsWith("ai_orchestrator")) return Bot;
  return Activity;
}

function humanizeEventType(eventType: string) {
  return eventType.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function summaryFromPayload(event: FamilyEventRow) {
  const p = event.payload;
  const summary =
    (typeof p?.summary === "string" && p.summary) ||
    (typeof p?.label === "string" && p.label) ||
    (typeof p?.title === "string" && p.title) ||
    (typeof p?.message === "string" && p.message) ||
    null;
  return summary;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AdminHistory() {
  const { tl } = useLocalizedContent();
  const { t } = useTranslation(["history", "common"]);
  const listEvents = useServerFn(listFamilyEventsFn);
  const loadReadiness = useServerFn(getDailyReadinessFn);
  const loadTimelineDays = useServerFn(listTimelineDaysFn);
  const [events, setEvents] = useState<FamilyEventRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [status, setStatus] = useState<"loading" | "idle" | "loading-more" | "error" | "empty">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(false);
  const [logDrawerDate, setLogDrawerDate] = useState<string | null>(null);
  const [viewDay, setViewDay] = useState<DailyDrawerDay | null>(null);
  const [pendingDay, setPendingDay] = useState<string | null>(null);
  const [readinessByDay, setReadinessByDay] = useState<Record<string, DailyReadinessRow>>({});

  const days = useMemo(
    () => bucketByDay(events, { today: t("history:today"), yesterday: t("history:yesterday") }),
    [events, t],
  );

  // Lazily fetch readiness for visible days that we don't have yet.
  useEffect(() => {
    const missing = days.map((d) => d.key).filter((k) => !readinessByDay[k]);
    if (missing.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) return;
        const rows = await loadReadiness({ data: { accessToken, days: missing.slice(0, 31) } });
        if (cancelled) return;
        setReadinessByDay((prev) => {
          const next = { ...prev };
          for (const r of rows) next[r.day] = r;
          return next;
        });
      } catch {
        // non-fatal; pills just stay hidden
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days.length]);

  async function loadPage(beforeCursor: string | null) {
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");

      setStatus(beforeCursor ? "loading-more" : "loading");
      const result = await listEvents({
        data: { accessToken, beforeOccurredAt: beforeCursor, limit: PAGE_SIZE },
      });

      setEvents((prev) => {
        const merged = beforeCursor ? [...prev, ...result.events] : result.events;
        const seen = new Set<string>();
        return merged.filter((e) => {
          if (seen.has(e.id)) return false;
          seen.add(e.id);
          return true;
        });
      });
      setCursor(result.nextCursor);
      setHasMore(result.nextCursor !== null);
      setStatus(result.events.length === 0 && !beforeCursor ? "empty" : "idle");
      setError(null);
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "history-load-failed");
    } finally {
      loadingRef.current = false;
    }
  }

  async function openDay(dayDate: string) {
    if (pendingDay) return;
    setPendingDay(dayDate);
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      // The day feed loads its own content — a missing index row must never
      // mean "nothing happens" when a parent taps the day view.
      if (!accessToken) {
        setViewDay(resolveDailyDrawerDay(dayDate, []) as DailyDrawerDay);
        return;
      }
      const result = await loadTimelineDays({
        data: { accessToken, fromDate: dayDate, toDate: dayDate, includeEmptyDays: true, limit: 7, futureLookahead: 0 },
      }).catch(() => null);
      setViewDay(resolveDailyDrawerDay(dayDate, result?.days ?? []) as DailyDrawerDay);
    } finally {
      setPendingDay(null);
    }
  }

  // Initial load
  useEffect(() => {
    void loadPage(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Infinite scroll observer
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingRef.current && hasMore) {
          void loadPage(cursor);
        }
      },
      { rootMargin: "400px 0px" },
    );
    obs.observe(node);
    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, hasMore]);

  return (
    <section className="flex flex-1 flex-col gap-6 pb-12">
      <header className="flex flex-col gap-1">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {t("history:history.phase")}
        </p>
        <h2 className="text-2xl font-semibold tracking-normal">{t("history:history.title")}</h2>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("history:history.subtitle")}</p>
      </header>

      {status === "loading" && events.length === 0 && (
        <div className="rounded-2xl border border-border glass-slate p-6 text-sm text-muted-foreground">
          {t("history:history.loading")}
        </div>
      )}

      {status === "error" && (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-6 text-sm text-destructive">
          {t("history:history.errorPrefix")}
          {error ? ` — ${error}` : ""}.{" "}
          <button
            type="button"
            onClick={() => void loadPage(null)}
            className="font-medium underline underline-offset-2"
          >
            {t("history:history.retry")}
          </button>
        </div>
      )}

      {status === "empty" && (
        <div className="rounded-2xl border border-dashed border-border glass-slate p-8 text-center">
          <Activity className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold">{t("history:history.empty.title")}</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {t("history:history.empty.body")}
          </p>
          <Button
            type="button"
            size="sm"
            className="mt-4"
            onClick={() => setLogDrawerDate(new Date().toISOString().slice(0, 10))}
          >
            <Plus className="mr-1 h-4 w-4" /> {t("history:history.empty.logToday")}
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-8">
        {days.map((day) => (
          <section key={day.key} className="flex flex-col gap-3">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 rounded-md bg-background/95 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/60">
              <button
                type="button"
                onClick={() => setLogDrawerDate(day.key)}
                className="group flex items-center gap-3 rounded-md px-1 text-left transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label={t("history:history.addEntryAria", { date: day.label })}
              >
                <h3 className="text-base font-semibold">{day.label}</h3>
                <span className="text-sm text-muted-foreground">
                  {t("history:history.events", { count: day.events.length })}
                </span>
                <Plus
                  className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                  aria-hidden="true"
                />
              </button>
              <div className="flex items-center gap-2">
                <Button type="button" size="icon" variant="outline" className="h-11 w-11" disabled={pendingDay === day.key} onClick={() => void openDay(day.key)} aria-label={t("history:history.openDayAria", { date: day.label })}>
                  {pendingDay === day.key ? <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </Button>
                <HealthPills row={readinessByDay[day.key]} />
                <DensityBar count={day.events.length} />
              </div>
            </div>

            <ol className="flex flex-col gap-2">
              {day.events.map((event) => {
                const Icon = eventIcon(event.eventType);
                const summary = tl(summaryFromPayload(event));
                return (
                  <li
                    key={event.id}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border glass-slate px-4 py-3 transition-colors",
                      severityClasses(event.severity),
                    )}
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-sm font-medium text-foreground">
                          {humanizeEventType(event.eventType)}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {formatTime(event.occurredAt)} · {event.source}
                        </span>
                      </div>
                      {summary && <p className="mt-1 text-sm text-foreground/80">{summary}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>

      <div ref={sentinelRef} aria-hidden="true" className="h-1 w-full" />

      {status === "loading-more" && (
        <p className="text-center text-sm text-muted-foreground">
          {t("history:history.loadingMore")}
        </p>
      )}
      {!hasMore && events.length > 0 && (
        <p className="text-center text-sm text-muted-foreground">
          {t("history:history.endOfTimeline")}
        </p>
      )}

      <RetroactiveLogDrawer
        date={logDrawerDate}
        onOpenChange={(open) => {
          if (!open) setLogDrawerDate(null);
        }}
        onSaved={() => {
          setLogDrawerDate(null);
          // Re-fetch the first page so the new event shows up immediately.
          void loadPage(null);
        }}
      />
      <DailyDrawer
        day={viewDay}
        onOpenChange={(open) => {
          if (!open) setViewDay(null);
        }}
      />
    </section>
  );
}

/** Tiny visual density indicator for the day header. */
function DensityBar({ count }: { count: number }) {
  const buckets = 5;
  const filled = Math.min(buckets, Math.ceil(count / 4));
  return (
    <div className="flex items-center gap-0.5" aria-hidden="true" title={`${count} events`}>
      {Array.from({ length: buckets }).map((_, i) => (
        <span
          key={i}
          className={cn("block h-2 w-1.5 rounded-sm", i < filled ? "bg-primary/70" : "bg-border")}
        />
      ))}
    </div>
  );
}

/** Sleep / SpO2 / Readiness pills shown in the day header. */
function HealthPills({ row }: { row: DailyReadinessRow | undefined }) {
  const { t } = useTranslation(["history"]);
  if (!row) return null;

  const pills: Array<{ key: string; label: string; tone: string; title: string }> = [];

  if (row.sleepMinutes != null) {
    const h = Math.floor(row.sleepMinutes / 60);
    const m = row.sleepMinutes % 60;
    const tone =
      row.sleepMinutes >= 480
        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700"
        : row.sleepMinutes >= 420
          ? "border-amber-500/40 bg-amber-500/10 text-amber-700"
          : "border-destructive/40 bg-destructive/10 text-destructive";
    pills.push({
      key: "sleep",
      label: `${h}h${m ? ` ${m}m` : ""}`,
      tone,
      title: t("history:pills.sleepTitle"),
    });
  }

  if (row.spo2NightAvg != null) {
    const v = Math.round(row.spo2NightAvg);
    const tone =
      v >= 95
        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700"
        : v >= 90
          ? "border-amber-500/40 bg-amber-500/10 text-amber-700"
          : "border-destructive/40 bg-destructive/10 text-destructive";
    pills.push({
      key: "spo2",
      label: `${v}%`,
      tone,
      title: t("history:pills.spo2Title"),
    });
  }

  if (row.readiness) {
    const tone =
      row.readiness.cap === "high"
        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700"
        : row.readiness.cap === "normal"
          ? "border-amber-500/40 bg-amber-500/10 text-amber-700"
          : "border-destructive/40 bg-destructive/10 text-destructive";
    pills.push({
      key: "readiness",
      label: `${t("history:pills.readiness")} ${row.readiness.score}`,
      tone,
      title: t(`history:pills.readinessCap.${row.readiness.cap}`),
    });
  }

  if (pills.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {pills.map((p) => (
        <span
          key={p.key}
          title={p.title}
          className={cn("rounded-full border px-2 py-0.5 text-sm font-medium leading-none", p.tone)}
        >
          {p.label}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* RetroactiveLogDrawer                                                */
/* ------------------------------------------------------------------ */

type RetroactiveLogDrawerProps = {
  date: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
};

function formatDateLong(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function RetroactiveLogDrawer({ date, onOpenChange, onSaved }: RetroactiveLogDrawerProps) {
  const { t } = useTranslation(["history", "common"]);
  const open = date !== null;
  const loadLogbook = useServerFn(getAdminDailyLogbook);
  const saveLogbook = useServerFn(saveAdminDailyLogbook);

  const [sleepRating, setSleepRating] = useState<number | null>(null);
  const [moodRating, setMoodRating] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "saving" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  // Pre-fill from existing entry when the drawer opens for a date.
  useEffect(() => {
    if (!date) return;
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
        const result = await loadLogbook({
          data: { accessToken, entryDate: date },
        });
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
    if (!date) return;
    if (sleepRating === null || moodRating === null) {
      setError(t("history:log.pickRating"));
      return;
    }
    try {
      setStatus("saving");
      setError(null);
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      await saveLogbook({
        data: {
          accessToken,
          entryDate: date,
          sleepRating,
          moodRating,
          notes,
        },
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
            <DrawerTitle>
              {t("history:log.title", { date: date ? formatDateLong(date) : "" })}
            </DrawerTitle>
            <DrawerDescription>{t("history:log.description")}</DrawerDescription>
          </DrawerHeader>

          <div className="flex flex-col gap-5 px-4 pb-2">
            <div className="grid grid-cols-2 gap-4">
              <RatingPicker
                label={t("history:log.sleep")}
                value={sleepRating}
                onChange={setSleepRating}
                disabled={status === "loading" || status === "saving"}
              />
              <RatingPicker
                label={t("history:log.mood")}
                value={moodRating}
                onChange={setMoodRating}
                disabled={status === "loading" || status === "saving"}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="retro-notes" className="text-sm font-semibold text-muted-foreground">
                {t("history:log.notes")}
              </Label>
              <TextDrawerField
                value={notes}
                onChange={setNotes}
                title={t("history:log.notes")}
                placeholder={t("history:log.notesPlaceholder")}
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
              {t("common:cancel")}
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
              {status === "saving" ? t("common:saving") : t("history:log.save")}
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
  return (
    <div className="flex flex-col gap-2">
      <Label className="text-sm font-semibold text-muted-foreground">{label} (1–5)</Label>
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
            aria-label={`${label} ${n}`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
