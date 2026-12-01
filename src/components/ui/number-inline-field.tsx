import { useEffect, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { ChevronsUpDown, Clock, Hash, Timer } from "lucide-react";

import { Input } from "@/components/ui/input";
import type { NumberFieldProps } from "@/components/ui/number-field-types";
import {
  parseNumericInput,
  parseTimeInput,
  stepNumeric,
} from "@elija-os/core/ui/numericInput";
import { cn } from "@/lib/utils";

/**
 * Desktop half of the adaptive numeric field: a plain typed input. Keyboard
 * users expect to type numbers rather than scroll a wheel. Validation and
 * clamping come from the same `numericInput` helpers the wheel uses.
 */
const VARIANT_ICON = {
  duration: Timer,
  time: Clock,
  integer: Hash,
} as const;

export function NumberInlineField(props: NumberFieldProps) {
  const {
    variant,
    value,
    onChange,
    label,
    placeholder,
    min,
    max,
    step,
    unit,
    disabled,
    className,
    triggerClassName,
    onSwitchToWheel,
    compact,
  } = props;
  const { t } = useTranslation("common");
  const Icon = VARIANT_ICON[variant];

  const [text, setText] = useState(() => toText(value));
  useEffect(() => {
    setText(toText(value));
  }, [value]);

  const rules = {
    min,
    max,
    step: step ?? (variant === "duration" ? 5 : 1),
    decimals: variant !== "integer",
  };

  function commit(raw: string) {
    if (variant === "time") {
      const parsed = parseTimeInput(raw);
      if (parsed === undefined) {
        setText(toText(value));
        return;
      }
      onChange(parsed);
      setText(parsed ?? "");
      return;
    }
    const parsed = parseNumericInput(raw, rules);
    if (parsed === undefined) {
      setText(toText(value));
      return;
    }
    onChange(parsed);
    setText(parsed == null ? "" : String(parsed));
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit(text);
      return;
    }
    if (variant === "time") return;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const current = parseNumericInput(text, rules);
      const next = stepNumeric(
        typeof current === "number" ? current : null,
        event.key === "ArrowUp" ? 1 : -1,
        rules,
      );
      onChange(next);
      setText(String(next));
    }
  };

  if (compact) {
    // Compact pill: icon + typed value + ′, one surface, one ink colour.
    return (
      <label
        data-number-field-trigger=""
        className={cn("inline-flex cursor-text items-center gap-1.5", className, triggerClassName)}
      >
        <Icon className="size-4 shrink-0 text-current" aria-hidden />
        <input
          type="text"
          inputMode={variant === "time" ? "numeric" : "decimal"}
          value={text}
          disabled={disabled}
          aria-label={label ?? t(`inputs.${defaultTitleKey(variant)}`)}
          placeholder="—"
          size={3}
          style={{ width: `${Math.max(1, text.length) + 0.2}ch` }}
          onChange={(event) => setText(event.target.value)}
          onBlur={(event) => commit(event.target.value)}
          onKeyDown={handleKeyDown}
          className="border-0 bg-transparent p-0 text-right font-semibold tabular-nums text-slate-800 shadow-none outline-none placeholder:text-slate-800"
        />
        {variant === "duration" ? <span aria-hidden className="-ml-1 font-semibold text-slate-800">′</span> : null}
      </label>
    );
  }

  return (
    <div className={cn("flex items-center gap-2", className, triggerClassName)}>
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      {label ? <span className="text-sm text-muted-foreground">{label}:</span> : null}
      <Input
        type="text"
        inputMode={variant === "time" ? "numeric" : "decimal"}
        value={text}
        disabled={disabled}
        aria-label={label ?? t(`inputs.${defaultTitleKey(variant)}`)}
        placeholder={placeholder ?? (variant === "time" ? "HH:MM" : undefined)}
        onChange={(event) => setText(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit(text);
            return;
          }
          if (variant === "time") return;
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            const current = parseNumericInput(text, rules);
            const next = stepNumeric(
              typeof current === "number" ? current : null,
              event.key === "ArrowUp" ? 1 : -1,
              rules,
            );
            onChange(next);
            setText(String(next));
          }
        }}
        className="h-11 max-w-28 rounded-xl border border-border bg-background text-center font-semibold text-foreground shadow-none focus-visible:bg-background"
      />
      {unit ? <span className="text-sm text-muted-foreground">{unit}</span> : null}
      {onSwitchToWheel ? (
        <button
          type="button"
          onClick={onSwitchToWheel}
          aria-label={t("inputs.useWheel")}
          title={t("inputs.useWheel")}
          className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <ChevronsUpDown className="size-5" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

function toText(value: NumberFieldProps["value"]): string {
  if (value == null || value === "") return "";
  return String(value);
}

function defaultTitleKey(variant: NumberFieldProps["variant"]): string {
  return variant === "duration" ? "pickDuration" : variant === "time" ? "pickTime" : "pickValue";
}
