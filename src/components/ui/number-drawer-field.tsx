import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronsUpDown, Clock, Hash, Keyboard, RotateCcw, Timer } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { NumberInlineField } from "@/components/ui/number-inline-field";
import { Input } from "@/components/ui/input";
import type { NumberFieldProps } from "@/components/ui/number-field-types";
import { Wheel, wheelRange } from "@/components/ui/wheel";
import { useFocusModeInputs } from "@/hooks/useFocusModeInputs";
import { useNumericEntryMode } from "@/hooks/useNumericEntryMode";
import { cn } from "@/lib/utils";
import { parseNumericInput, parseTimeInput } from "@elija-os/core/ui/numericInput";

/**
 * Adaptive numeric/time/duration field.
 *
 *  - Mobile (narrow / coarse pointer): iOS-style wheel picker inside a Vaul
 *    drawer — never opens the native keyboard.
 *  - Desktop: plain inline typed input, because keyboard users expect to type.
 *
 * Variants:
 *  - `duration` — single wheel of minutes (5-min step by default)
 *  - `time`     — two wheels: hour (00–23) + minute (00–59, 5-min step by default)
 *  - `integer`  — single wheel of integers in [min, max]
 *
 * Use this in place of every `<Input type="number">` / `<Input type="time">`
 * on the admin surface. See `mem://design/number-and-text-drawer-fields`.
 */
export type NumberDrawerFieldProps = NumberFieldProps;

export function NumberDrawerField(props: NumberDrawerFieldProps) {
  const wheelMode = useFocusModeInputs();
  const [entryMode, setEntryMode] = useNumericEntryMode(props.variant);

  if (!wheelMode) return <NumberInlineField {...props} />;
  return (
    <NumberWheelField
      {...props}
      entryMode={entryMode}
      onEntryModeChange={setEntryMode}
    />
  );
}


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
/* Mobile wheel component                                              */
/* ------------------------------------------------------------------ */

export function NumberWheelField(
  props: NumberDrawerFieldProps & {
    entryMode?: "wheel" | "typed";
    onEntryModeChange?: (mode: "wheel" | "typed") => void;
  },
) {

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
    compactMobile,
    compact,
    iconOnlyWhenEmpty,
    drawerClassName,
    drawerOverlayClassName,
    entryMode = "wheel",
    onEntryModeChange,
  } = props;

  const [open, setOpen] = useState(false);
  const { t } = useTranslation("common");

  // Local draft so the wheel can scroll freely; commit on Done.
  const [draftNumber, setDraftNumber] = useState<number>(0);
  const [draftHour, setDraftHour] = useState<number>(0);
  const [draftMin, setDraftMin] = useState<number>(0);
  const [draftText, setDraftText] = useState("");
  const typedInputRef = useRef<HTMLInputElement>(null);

  // Hydrate draft when opening.
  useEffect(() => {
    if (!open) return;
    if (variant === "time") {
      const parsed = parseHHMM(value as string) ?? { h: 9, m: 0 };
      setDraftHour(parsed.h);
      setDraftMin(parsed.m);
      setDraftText(`${pad2(parsed.h)}:${pad2(parsed.m)}`);
    } else {
      const n =
        typeof value === "number"
          ? value
          : typeof value === "string" && value !== ""
          ? Number(value)
          : (min ?? 0);
      setDraftNumber(Number.isFinite(n) ? n : (min ?? 0));
      setDraftText(String(Number.isFinite(n) ? n : (min ?? 0)));
    }
  }, [open, variant, value, min]);

  useEffect(() => {
    if (!open || entryMode !== "typed") return;
    window.setTimeout(() => typedInputRef.current?.focus(), 80);
  }, [entryMode, open]);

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

  function switchEntryMode(next: "wheel" | "typed") {
    if (next === "typed") {
      setDraftText(
        variant === "time"
          ? `${pad2(draftHour)}:${pad2(draftMin)}`
          : String(draftNumber),
      );
    } else if (variant === "time") {
      const parsed = parseTimeInput(draftText);
      const parts = parsed ? parseHHMM(parsed) : null;
      if (parts) {
        setDraftHour(parts.h);
        setDraftMin(parts.m);
      }
    } else {
      const parsed = parseNumericInput(draftText, {
        min,
        max,
        step,
        decimals: variant !== "integer",
      });
      if (typeof parsed === "number") setDraftNumber(parsed);
    }
    onEntryModeChange?.(next);
  }

  function handleDone() {
    if (entryMode === "typed") {
      if (variant === "time") {
        const parsed = parseTimeInput(draftText);
        if (parsed !== undefined) onChange(parsed);
      } else {
        const parsed = parseNumericInput(draftText, {
          min,
          max,
          step,
          decimals: variant !== "integer",
        });
        if (parsed !== undefined) onChange(parsed);
      }
      setOpen(false);
      return;
    }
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
        data-number-field-trigger=""
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          "h-9 justify-start gap-2 font-normal",
          !compact && (value == null || value === "") && "text-muted-foreground",
          triggerClassName,
          className,
        )}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        {label && !compact ? <span className={cn("text-muted-foreground", compactMobile && "hidden sm:inline")}>{label}:</span> : null}
        {compact ? null : <span className={cn(compactMobile && "hidden sm:inline")}>{triggerText}</span>}
        {(compactMobile || compact) && !(iconOnlyWhenEmpty && (value == null || value === "")) ? (
          <span className={cn("font-semibold tabular-nums", !compact && "sm:hidden")}>
            {value == null || value === "" ? "—" : variant === "duration" ? `${value}′` : triggerText}
          </span>
        ) : null}
      </Button>

      <DrawerContent
        className={cn("max-h-[80vh]", drawerClassName)}
        {...(drawerOverlayClassName ? { overlayClassName: drawerOverlayClassName } : {})}
      >
        <DrawerHeader className="flex-row items-center justify-between gap-2">
          <DrawerTitle>{title ?? label ?? defaultTitle(variant, t)}</DrawerTitle>
          {onEntryModeChange ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => switchEntryMode(entryMode === "wheel" ? "typed" : "wheel")}
              aria-label={t(entryMode === "wheel" ? "inputs.typeInstead" : "inputs.useWheel")}
              title={t(entryMode === "wheel" ? "inputs.typeInstead" : "inputs.useWheel")}
              className="size-11 shrink-0 rounded-full text-foreground hover:bg-accent"
            >
              {entryMode === "wheel" ? <Keyboard className="size-5" aria-hidden /> : <ChevronsUpDown className="size-5" aria-hidden />}
            </Button>
          ) : null}
        </DrawerHeader>

        <div className="flex min-h-[300px] items-center justify-center gap-3 px-6 py-4">
          {entryMode === "typed" ? (
            <div className="flex w-full max-w-sm items-center justify-center gap-3 rounded-2xl bg-secondary p-4 shadow-sm ring-1 ring-border">
              <Icon className="size-5 shrink-0 text-foreground" aria-hidden />
              <Input
                ref={typedInputRef}
                type="text"
                inputMode={variant === "time" ? "numeric" : "decimal"}
                value={draftText}
                onChange={(event) => setDraftText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    handleDone();
                  }
                }}
                aria-label={title ?? label ?? defaultTitle(variant, t)}
                placeholder={variant === "time" ? "HH:MM" : "0"}
                className="h-14 min-w-0 flex-1 rounded-xl border border-border bg-background text-center text-2xl font-bold text-foreground shadow-none focus-visible:bg-background"
              />
              {unit ? <span className="shrink-0 text-base font-semibold text-foreground">{unit}</span> : null}
            </div>
          ) : variant === "time" ? (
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
          <p className="px-6 pb-2 text-center text-sm text-destructive">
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
