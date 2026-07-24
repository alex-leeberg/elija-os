import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlarmClock, Clock3, X, Loader2, Trash2, MoonStar } from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  cancelReminderFn,
  listActiveRemindersFn,
  snoozeReminderFn,
} from "@/server/futureTimeline.functions";
import { cn } from "@/lib/utils";

type Reminder = {
  id: string;
  title: string;
  notes: string | null;
  dueDate: string | null;
  dueTime: string | null;
};

type Bucket = { label: string; items: Reminder[] };

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function bucketize(items: Reminder[]): Bucket[] {
  const today = startOfDay(new Date());
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const weekEnd = new Date(today);
  weekEnd.setDate(today.getDate() + 7);

  const buckets: Record<string, Reminder[]> = {
    Overdue: [],
    Today: [],
    Tomorrow: [],
    "This week": [],
    Later: [],
    Someday: [],
  };

  const sorted = [...items].sort((a, b) => {
    const ak = `${a.dueDate ?? "9999-12-31"} ${a.dueTime ?? "99:99"}`;
    const bk = `${b.dueDate ?? "9999-12-31"} ${b.dueTime ?? "99:99"}`;
    return ak.localeCompare(bk);
  });

  for (const r of sorted) {
    if (!r.dueDate) {
      buckets.Someday.push(r);
      continue;
    }
    const d = startOfDay(new Date(`${r.dueDate}T00:00:00`));
    if (d < today) buckets.Overdue.push(r);
    else if (d.getTime() === today.getTime()) buckets.Today.push(r);
    else if (d.getTime() === tomorrow.getTime()) buckets.Tomorrow.push(r);
    else if (d < weekEnd) buckets["This week"].push(r);
    else buckets.Later.push(r);
  }

  return Object.entries(buckets)
    .filter(([, v]) => v.length > 0)
    .map(([label, items]) => ({ label, items }));
}

function formatWhen(r: Reminder) {
  if (!r.dueDate) return "No date";
  const d = new Date(`${r.dueDate}T00:00:00`);
  const day = d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  return r.dueTime ? `${day} · ${r.dueTime.slice(0, 5)}` : day;
}

export function RemindersDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const listFn = useServerFn(listActiveRemindersFn);
  const snoozeFn = useServerFn(snoozeReminderFn);
  const cancelFn = useServerFn(cancelReminderFn);

  const [items, setItems] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      const res = await listFn({ data: { accessToken, limit: 50 } });
      setItems(
        (res.items ?? []).map((it) => ({
          id: it.id,
          title: it.title,
          notes: it.notes,
          dueDate: it.dueDate,
          dueTime: it.dueTime,
        })),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "load-failed");
    } finally {
      setLoading(false);
    }
  }, [listFn]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  async function withToken<T>(fn: (token: string) => Promise<T>): Promise<T> {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("admin-auth-required");
    return fn(token);
  }

  async function handleSnooze(r: Reminder, minutes: number) {
    setBusyId(r.id);
    try {
      await withToken((accessToken) =>
        snoozeFn({ data: { accessToken, reminderId: r.id, relativeMinutes: minutes } }),
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "snooze-failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(r: Reminder) {
    if (!window.confirm(`Cancel reminder "${r.title}"?`)) return;
    setBusyId(r.id);
    try {
      await withToken((accessToken) => cancelFn({ data: { accessToken, reminderId: r.id } }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "cancel-failed");
    } finally {
      setBusyId(null);
    }
  }

  const buckets = bucketize(items);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader className="flex flex-row items-start justify-between gap-3 border-b border-border/60 pb-4">
          <div className="text-left">
            <DrawerTitle className="flex items-center gap-2">
              <AlarmClock className="h-5 w-5 text-primary" aria-hidden="true" />
              Reminders
            </DrawerTitle>
            <DrawerDescription className="mt-1">
              Everything Bear is holding for you. Snooze, complete, or cancel inline.
            </DrawerDescription>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="rounded-full border border-border bg-background p-2 text-muted-foreground hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </DrawerHeader>

        <div className="overflow-y-auto px-4 pb-10 pt-4 sm:px-6">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading reminders…
            </div>
          )}
          {!loading && error && (
            <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
              {error}
            </div>
          )}
          {!loading && !error && items.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
              <AlarmClock className="h-8 w-8 opacity-40" aria-hidden="true" />
              <p>No active reminders. Ask Bear to remind you of anything.</p>
            </div>
          )}

          <div className="flex flex-col gap-6">
            {buckets.map((bucket) => (
              <section key={bucket.label} className="flex flex-col gap-2">
                <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {bucket.label}
                </h3>
                <ul className="flex flex-col gap-2">
                  {bucket.items.map((r) => (
                    <li
                      key={r.id}
                      className={cn(
                        "rounded-2xl border border-border bg-card p-3 shadow-sm transition-opacity",
                        busyId === r.id && "opacity-60",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {r.title}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock3 className="h-3 w-3" aria-hidden="true" />
                            {formatWhen(r)}
                          </p>
                          {r.notes && (
                            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                              {r.notes}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCancel(r)}
                          disabled={busyId === r.id}
                          aria-label="Cancel reminder"
                          className="rounded-full border border-transparent p-1.5 text-muted-foreground transition-colors hover:border-border hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === r.id}
                          onClick={() => handleSnooze(r, 15)}
                          className="h-7 rounded-full px-2.5 text-xs"
                        >
                          <Clock3 className="mr-1 h-3 w-3" /> 15m
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === r.id}
                          onClick={() => handleSnooze(r, 60)}
                          className="h-7 rounded-full px-2.5 text-xs"
                        >
                          1h
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === r.id}
                          onClick={() => handleSnooze(r, 60 * 3)}
                          className="h-7 rounded-full px-2.5 text-xs"
                        >
                          3h
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === r.id}
                          onClick={() => handleSnooze(r, 60 * 24)}
                          className="h-7 rounded-full px-2.5 text-xs"
                        >
                          <MoonStar className="mr-1 h-3 w-3" /> Tomorrow
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
