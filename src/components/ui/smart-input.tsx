import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FOCUS_MODE_FIELD_ATTR, FocusModeEditor } from "@/components/ui/focus-mode-editor";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useFocusModeInputs } from "@/hooks/useFocusModeInputs";
import { shouldSeedDraft } from "@elija-os/core/ui/drawerDraft";
import { cn } from "@/lib/utils";

/**
 * SmartInput / SmartTextarea — universal text field.
 *
 * Desktop: a plain inline `<Input>` / `<Textarea>`, unchanged.
 * Mobile:  a value-preview button that opens `FocusModeEditor`, a fullscreen
 *          surface anchored to the visual viewport so the on-screen keyboard
 *          can never cover the field (the classic bottom-drawer failure).
 *
 * The overlay keeps a local draft, seeded only on the closed → open transition,
 * so parent re-renders can never clobber in-flight typing. The parent form
 * remains the single source of truth.
 */
export type SmartTextFieldProps = {
  value: string;
  onChange: (next: string) => void;
  /** Small caps label rendered above the preview; also the default overlay title. */
  label?: string;
  placeholder?: string;
  /** Overlay title override. */
  title?: string;
  maxLength?: number;
  disabled?: boolean;
  /** Single-line semantics (no newlines). Implicit for `SmartInput`. */
  singleLine?: boolean;
  wrapPreview?: boolean;
  autoGrow?: boolean;
  onEnter?: (value: string) => void;
  /** Rows for the inline desktop textarea. */
  rows?: number;
  id?: string;
  name?: string;
  autoFocus?: boolean;
  inputMode?: "text" | "email" | "url" | "search" | "tel" | "numeric" | "decimal";
  autoComplete?: string;
  /** Forwarded to the real field on both paths (e.g. "characters" for codes). */
  autoCapitalize?: "off" | "none" | "on" | "sentences" | "words" | "characters";

  className?: string;
  /** Extra classes for the mobile trigger button. */
  triggerClassName?: string;
  /** Mark the visible desktop label as required. */
  required?: boolean;
  /** Suppress the visible desktop label (an outer field already renders one). */
  hideLabel?: boolean;
  "aria-label"?: string;
};

function SmartTextField(props: SmartTextFieldProps & { multiline: boolean }) {
  const {
    value,
    onChange,
    label,
    placeholder,
    title,
    maxLength,
    disabled,
    singleLine,
    wrapPreview,
    autoGrow,
    onEnter,
    rows,
    id,
    name,
    autoFocus,
    inputMode,
    autoComplete,
    autoCapitalize,

    className,
    triggerClassName,
    required,
    hideLabel,
    multiline,
  } = props;

  const autoId = useId();

  const focusMode = useFocusModeInputs();
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const inlineRef = useRef<HTMLTextAreaElement>(null);
  const wasOpen = useRef(false);

  // Seed the draft only on the closed → open transition. Focusing the field is
  // FocusModeEditor's job (`onOpenAutoFocus`), so no timers race with Radix here.
  useEffect(() => {
    const seed = shouldSeedDraft(wasOpen.current, open);
    wasOpen.current = open;
    if (!seed) return;
    setDraft(value);
  }, [open, value]);

  useEffect(() => {
    const field = inlineRef.current;
    if (!autoGrow || !field || focusMode) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  }, [value, autoGrow, focusMode]);

  const enforceSingleLine = singleLine || !multiline;
  /* Same id on both paths, so callers can focus or jump to the field whether it
   * renders as an inline input (desktop) or as the preview trigger (mobile). */
  const fieldId = id ?? autoId;

  function commitDraft(next: string) {
    if (enforceSingleLine) next = next.replace(/[\r\n]+/g, " ");
    if (maxLength && next.length > maxLength) return;
    setDraft(next);
  }

  /* ---------------- Desktop / SSR: plain inline field ---------------- */
  if (!focusMode) {
    // The mobile path shows the label inside the preview button. On the desktop
    // path the label used to be an `aria-label` only, which left a form looking
    // like a stack of nameless boxes. Render a real `<label>` so sighted and
    // assistive users get the same information.
    const showLabel = Boolean(label) && !hideLabel;
    const shared = {
      id: fieldId,
      name,
      value,
      disabled,
      placeholder,
      maxLength,
      autoFocus,
      autoComplete,
      autoCapitalize,
      "aria-label": showLabel ? undefined : (props["aria-label"] ?? label ?? title),
    };

    const field = multiline || wrapPreview ? (
      <Textarea
        {...shared}
        ref={inlineRef}
        rows={rows ?? (wrapPreview ? 2 : 4)}
        onChange={(event) => onChange(enforceSingleLine ? event.target.value.replace(/[\r\n]+/g, " ") : event.target.value)}
        onKeyDown={(event) => {
          if (enforceSingleLine && event.key === "Enter") {
            event.preventDefault();
            onEnter?.(value);
          }
        }}
        className={className}
      />
    ) : (
      <Input
        {...shared}
        inputMode={inputMode}
        onChange={(event) => onChange(event.target.value)}
        className={className}
      />
    );

    if (!showLabel) return field;

    return (
      <div className="grid w-full min-w-0 gap-1.5">
        <label htmlFor={fieldId} className="text-sm font-semibold text-slate-700">
          {label}
          {required ? (
            <span className="ml-1 text-primary" aria-hidden>
              *
            </span>
          ) : null}
        </label>
        {field}
      </div>
    );
  }

  /* ---------------- Mobile: preview trigger + focus overlay ---------------- */
  const isEmpty = !value.trim();
  const previewText = value.trim() || placeholder || "—";
  const overlayTitle = title ?? label ?? placeholder ?? t("inputs.editText");

  return (
    <>
      <Button
        type="button"
        id={fieldId}
        variant="outline"
        data-smart-input-trigger=""
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-label={props["aria-label"] ?? overlayTitle}
        className={cn(
          /* Own ink: the light field must never inherit a dark drawer's white
             text — that hid every typed note in the "Wie war's?" drawer. */
          "h-auto min-h-11 w-full min-w-0 justify-between gap-2 overflow-hidden whitespace-normal py-2 text-left font-normal text-foreground",
          isEmpty && "text-muted-foreground",
          triggerClassName,
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 overflow-hidden">
          {label ? (
            <span className="w-full truncate text-xs uppercase tracking-wide text-muted-foreground">
              {label}
            </span>
          ) : null}
          <span
            className={cn(
              "w-full max-w-full break-words text-base",
              wrapPreview ? "whitespace-normal leading-relaxed" : multiline ? "line-clamp-2" : "truncate",
            )}
          >
            {previewText}
          </span>
        </span>
        <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Button>

      <FocusModeEditor
        open={open}
        title={overlayTitle}
        onCancel={() => setOpen(false)}
        onSave={() => {
          onChange(draft);
          setOpen(false);
        }}
        footer={maxLength ? `${draft.length} / ${maxLength}` : undefined}
      >
        <Textarea
          ref={fieldRef}
          {...{ [FOCUS_MODE_FIELD_ATTR]: "" }}
          value={draft}
          onChange={(event) => commitDraft(event.target.value)}
          onKeyDown={(event) => {
            if (enforceSingleLine && event.key === "Enter") {
              event.preventDefault();
              onChange(draft);
              setOpen(false);
              onEnter?.(draft);
            }
          }}
          placeholder={placeholder}
          inputMode={inputMode}
          autoComplete={autoComplete}
          autoCapitalize={autoCapitalize}
          enterKeyHint={enforceSingleLine ? "done" : "enter"}
          className={cn(
            // Fullscreen canvas: no card, no border — the text sits on the surface.
            "min-h-0 w-full resize-none px-0 text-base leading-relaxed shadow-none",
            "border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0",
            enforceSingleLine && !wrapPreview ? "h-14 shrink-0" : "h-full flex-1",
          )}
        />
      </FocusModeEditor>
    </>
  );
}

export function SmartInput(props: SmartTextFieldProps) {
  return <SmartTextField {...props} multiline={false} />;
}

export function SmartTextarea(props: SmartTextFieldProps) {
  return <SmartTextField {...props} multiline />;
}
