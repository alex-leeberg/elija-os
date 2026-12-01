/**
 * TimePickerDrawer — Vaul scroll-snap picker for an HH:MM time of day.
 *
 * Hours: 0–23. Minutes: 0, 10, 20, 30, 40, 50.
 * Always opens in a Drawer (mobile-first rule — never a Popover).
 *
 * Controlled via `value` / `onChange` with `{ hour, minute }`. The "Now"
 * button snaps both wheels to the current local clock time.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Clock } from "lucide-react";

import { berlinHHMM, now as berlinNow } from "@/lib/time/berlinNow";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Wheel, wheelRange } from "@/components/ui/wheel";
import { cn } from "@/lib/utils";

export type TimePickerValue = { hour: number; minute: number };

const HOURS = wheelRange(0, 23, 1);
const MINUTES = [0, 10, 20, 30, 40, 50];

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export function formatTime(v: TimePickerValue): string {
  return `${pad2(v.hour)}:${pad2(v.minute)}`;
}

function nearestMinuteStep(m: number): number {
  let best = MINUTES[0];
  let bestDiff = Math.abs(m - best);
  for (const candidate of MINUTES) {
    const d = Math.abs(m - candidate);
    if (d < bestDiff) {
      best = candidate;
      bestDiff = d;
    }
  }
  return best;
}

export function nowTimePickerValue(): TimePickerValue {
  // Use the centralized Berlin clock so the "Now" button matches the planner,
  // Live view, and Kid View — see `mem://design/replan-preserves-past`.
  const [hhStr, mmStr] = berlinHHMM(berlinNow()).split(":");
  const hour = Number.parseInt(hhStr, 10) || 0;
  const minute = Number.parseInt(mmStr, 10) || 0;
  return { hour, minute: nearestMinuteStep(minute) };
}

export function TimePickerDrawer({
  value,
  onChange,
  label,
  triggerClassName,
}: {
  value: TimePickerValue;
  onChange: (next: TimePickerValue) => void;
  label?: string;
  triggerClassName?: string;
}) {
  const { t } = useTranslation(["history", "common"]);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<TimePickerValue>(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  function commitNow() {
    setDraft(nowTimePickerValue());
  }

  function commit() {
    onChange(draft);
    setOpen(false);
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-md border border-border glass-chip px-3 text-sm font-mono tabular-nums text-foreground transition-colors hover:bg-white/60",
            triggerClassName,
          )}
          aria-label={label ?? t("history:timePicker.label", { defaultValue: "Time" })}
        >
          <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          {formatTime(value)}
        </button>
      </DrawerTrigger>
      <DrawerContent className="max-h-[80vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle>
            {label ?? t("history:timePicker.title", { defaultValue: "Pick a time" })}
          </DrawerTitle>
        </DrawerHeader>

        <div className="flex items-center justify-center gap-3 px-6 pb-2">
          <Wheel
            ariaLabel={t("history:timePicker.hours", { defaultValue: "Hours" })}
            options={HOURS}
            value={draft.hour}
            onChange={(hour) => setDraft((d) => ({ ...d, hour }))}
            format={pad2}
          />
          <span className="text-2xl font-semibold text-muted-foreground">:</span>
          <Wheel
            ariaLabel={t("history:timePicker.minutes", { defaultValue: "Minutes" })}
            options={MINUTES}
            value={nearestMinuteStep(draft.minute)}
            onChange={(minute) => setDraft((d) => ({ ...d, minute }))}
            format={pad2}
          />
        </div>

        <div className="flex justify-center px-6 pb-2">
          <Button type="button" variant="ghost" size="sm" onClick={commitNow}>
            {t("history:timePicker.now", { defaultValue: "Now" })}
          </Button>
        </div>

        <DrawerFooter className="px-4 pt-2">
          <Button type="button" onClick={commit}>
            {t("common:done", { defaultValue: "Done" })}
          </Button>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            {t("common:cancel", { defaultValue: "Cancel" })}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

/** Combine a YYYY-MM-DD day (or today if null) with HH:MM into an ISO string. */
export function combineDayWithTime(
  dayDate: string | null,
  v: TimePickerValue,
): string {
  const day = dayDate ?? new Date().toISOString().slice(0, 10);
  const d = new Date(`${day}T${pad2(v.hour)}:${pad2(v.minute)}:00`);
  return d.toISOString();
}
