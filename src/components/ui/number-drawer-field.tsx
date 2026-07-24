import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Clock, Hash, RotateCcw, Timer } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Wheel, wheelRange } from "@/components/ui/wheel";
import { cn } from "@/lib/utils";

/**
 * Mobile-first numeric/time/duration field. NEVER opens the native keyboard
 * — value is edited via an iOS-style wheel picker inside a Vaul drawer.
 *
 * Variants:
 *  - `duration` — single wheel of minutes (5-min step by default)
 *  - `time`     — two wheels: hour (00–23) + minute (00–59, 5-min step by default)
 *  - `integer`  — single wheel of integers in [min, max]
 *
 * Use this in place of every `<Input type="number">` / `<Input type="time">`
 * on the admin surface. See `mem://design/number-and-text-drawer-fields`.
 */
export type NumberDrawerFieldProps = {
  variant: "duration" | "time" | "integer";
  /** For `duration` / `integer` → numeric value. For `time` → "HH:MM" string. */
  value: number | string | null | undefined;
  onChange: (next: number | string | null) => void;
  /** Trigger label prefix (e.g. "Dauer", "Start"). */
  label?: string;
  /** Optional placeholder when value is empty. */
  placeholder?: string;
  /** Inclusive bounds for `duration` / `integer`. Ignored for `time`. */
  min?: number;
  max?: number;
  /** Wheel step. Defaults: duration=5, integer=1, time minute=5. */
  step?: number;
  /** Unit suffix shown in the trigger and drawer (e.g. "Min", "g"). */
  unit?: string;
  /** Allow Reset/Clear → onChange(null). */
  clearable?: boolean;
  /** Drawer title; defaults from variant. */
  title?: string;
  className?: string;
  triggerClassName?: string;
  /** Additional clamp for `time`: minimum allowed "HH:MM". */
  minTime?: string;
  disabled?: boolean;
};

const VARIANT_ICON = {
  duration: Timer,
  time: Clock,
  integer: Hash,
} as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseHHMM(v: string | number | null | undefined): { h: number; m: number } | null {
  if (typeof v !== "string") return null;
  const m = v.slice(0, 5).match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  return { h: Number(m[1]), m: Number(m[2]) };
}

const range = wheelRange;

/* ------------------------------------------------------------------ */
/* Trigger label                                                       */
/* ------------------------------------------------------------------ */

function formatTrigger(props: NumberDrawerFieldProps): string {
  const { variant, value, unit, placeholder } = props;
  if (value == null || value === "") return placeholder ?? "—";
  if (variant === "time") return typeof value === "string" ? value : "—";
  return unit ? `${value} ${unit}` : String(value);
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function NumberDrawerField(props: NumberDrawerFieldProps) {
  const {
    variant,
    value,
    onChange,
    label,
    min,
    max,
    step,
    unit,
    clearable = true,
    title,
    className,
    triggerClassName,
    minTime,
    disabled,
  } = props;

  const [open, setOpen] = useState(false);
  const { t } = useTranslation("common");

  // Local draft so the wheel can scroll freely; commit on Done.
  const [draftNumber, setDraftNumber] = useState<number>(0);
  const [draftHour, setDraftHour] = useState<number>(0);
  const [draftMin, setDraftMin] = useState<number>(0);

  // Hydrate draft when opening.
  useEffect(() => {
    if (!open) return;
    if (variant === "time") {
      const parsed = parseHHMM(value as string) ?? { h: 9, m: 0 };
      setDraftHour(parsed.h);
      setDraftMin(parsed.m);
    } else {
      const n =
        typeof value === "number"
          ? value
          : typeof value === "string" && value !== ""
          ? Number(value)
          : (min ?? 0);
      setDraftNumber(Number.isFinite(n) ? n : (min ?? 0));
    }
  }, [open, variant, value, min]);

  const Icon = VARIANT_ICON[variant];
  const triggerText = formatTrigger(props);

  // Wheel options
  const numberOptions =
    variant === "time"
      ? []
      : range(min ?? 0, max ?? (variant === "duration" ? 240 : 100), step ?? (variant === "duration" ? 5 : 1));
  const hourOptions = range(0, 23, 1);
  const minuteOptions = range(0, 55, step ?? 5);

  const minTimeParsed = parseHHMM(minTime);
  const violatesMinTime =
    variant === "time" &&
    minTimeParsed != null &&
    (draftHour < minTimeParsed.h || (draftHour === minTimeParsed.h && draftMin < minTimeParsed.m));

  function handleDone() {
    if (variant === "time") {
      if (violatesMinTime && minTimeParsed) {
        onChange(`${pad2(minTimeParsed.h)}:${pad2(minTimeParsed.m)}`);
      } else {
        onChange(`${pad2(draftHour)}:${pad2(draftMin)}`);
      }
    } else {
      onChange(draftNumber);
    }
    setOpen(false);
  }

  function handleClear() {
    onChange(null);
    setOpen(false);
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          "h-9 justify-start gap-2 font-normal",
          (value == null || value === "") && "text-muted-foreground",
          triggerClassName,
          className,
        )}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        {label ? <span className="text-muted-foreground">{label}:</span> : null}
        <span>{triggerText}</span>
      </Button>

      <DrawerContent className="max-h-[80vh]">
        <DrawerHeader>
          <DrawerTitle>{title ?? label ?? defaultTitle(variant, t)}</DrawerTitle>
        </DrawerHeader>

        <div className="flex items-center justify-center gap-3 py-4">
          {variant === "time" ? (
            <>
              <Wheel
                ariaLabel="Hour"
                options={hourOptions}
                value={draftHour}
                onChange={setDraftHour}
                format={pad2}
              />
              <span className="text-2xl font-semibold text-muted-foreground">:</span>
              <Wheel
                ariaLabel="Minute"
                options={minuteOptions}
                value={draftMin}
                onChange={setDraftMin}
                format={pad2}
              />
            </>
          ) : (
            <>
              <Wheel
                ariaLabel={variant}
                options={numberOptions}
                value={draftNumber}
                onChange={setDraftNumber}
              />
              {unit ? (
                <span className="text-base text-muted-foreground">{unit}</span>
              ) : null}
            </>
          )}
        </div>

        {violatesMinTime ? (
          <p className="px-6 pb-2 text-center text-xs text-destructive">
            {t("inputs.minTimeError", { time: minTime })}
          </p>
        ) : null}

        <DrawerFooter className="flex-row gap-2">
          {clearable ? (
            <Button
              type="button"
              variant="ghost"
              onClick={handleClear}
              className="flex-1"
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              {t("clear")}
            </Button>
          ) : null}
          <Button type="button" onClick={handleDone} className="flex-1">
            {t("done")}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

function defaultTitle(
  variant: NumberDrawerFieldProps["variant"],
  t: (key: string) => string,
): string {
  switch (variant) {
    case "duration":
      return t("inputs.pickDuration");
    case "time":
      return t("inputs.pickTime");
    case "integer":
      return t("inputs.pickValue");
  }
}
