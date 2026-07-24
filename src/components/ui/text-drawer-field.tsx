import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Drawer as DrawerPrimitive } from "vaul";
import { Pencil, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * Mobile-first replacement for any `<Textarea>` / multi-line `<Input>` that
 * risks being covered by the on-screen keyboard. Renders as an outline
 * button; tap → opens a Vaul drawer whose textarea is anchored directly
 * above the visual viewport (which shrinks for the keyboard on iOS Safari).
 *
 * Mirrors the keyboard-aware sizing pattern used by `ChatDrawer.tsx`.
 *
 * See `mem://design/number-and-text-drawer-fields`.
 */
export type TextDrawerFieldProps = {
  value: string;
  onChange: (next: string) => void;
  /** Trigger label (above the value preview). Optional. */
  label?: string;
  placeholder?: string;
  /** Drawer title; defaults to label/placeholder. */
  title?: string;
  /** Single-line drawer (still no keyboard overlap). */
  singleLine?: boolean;
  /** Max characters; soft enforced. */
  maxLength?: number;
  /** Disable the trigger. */
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
};

/**
 * Track the visual viewport height so the drawer shrinks when the iOS
 * keyboard appears. Identical to the helper in `ChatDrawer.tsx`.
 */
function useVisualViewportHeight(): string {
  const [h, setH] = useState<string>("100dvh");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setH(`${Math.round(vv.height)}px`);
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return h;
}

export function TextDrawerField(props: TextDrawerFieldProps) {
  const {
    value,
    onChange,
    label,
    placeholder,
    title,
    singleLine,
    maxLength,
    disabled,
    className,
    triggerClassName,
  } = props;

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const vvHeight = useVisualViewportHeight();
  const { t } = useTranslation("common");

  useEffect(() => {
    if (open) {
      setDraft(value);
      // Focus shortly after the drawer mounts so the keyboard opens cleanly.
      const t = window.setTimeout(() => {
        taRef.current?.focus();
        taRef.current?.setSelectionRange(value.length, value.length);
      }, 60);
      return () => window.clearTimeout(t);
    }
  }, [open, value]);

  const previewText = value.trim() || placeholder || "—";
  const isEmpty = !value.trim();

  function handleSave() {
    onChange(draft);
    setOpen(false);
  }
  function handleCancel() {
    setOpen(false);
  }

  return (
    <DrawerPrimitive.Root
      open={open}
      onOpenChange={setOpen}
      shouldScaleBackground={false}
      dismissible
      repositionInputs={false}
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          "h-auto min-h-9 w-full justify-between gap-2 whitespace-normal py-2 text-left font-normal",
          isEmpty && "text-muted-foreground",
          triggerClassName,
          className,
        )}
      >
        <span className="flex flex-col items-start gap-0.5">
          {label ? (
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              {label}
            </span>
          ) : null}
          <span className="line-clamp-2 text-sm">{previewText}</span>
        </span>
        <Pencil className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      </Button>

      <DrawerPrimitive.Portal>
        <DrawerPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/40" />
        <DrawerPrimitive.Content
          aria-describedby={undefined}
          style={{ height: vvHeight, maxHeight: vvHeight }}
          className="fixed inset-x-0 bottom-0 z-[61] flex flex-col rounded-t-2xl border-t border-border bg-background outline-none"
        >
          <div className="mx-auto mt-2 mb-1 h-1.5 w-12 shrink-0 rounded-full bg-muted" />
          <div className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
            <DrawerPrimitive.Title className="text-base font-semibold">
              {title ?? label ?? placeholder ?? t("inputs.editText")}
            </DrawerPrimitive.Title>
            <button
              type="button"
              onClick={handleCancel}
              aria-label={t("close")}
              className="rounded-full border border-border bg-background p-1.5 text-muted-foreground hover:bg-accent"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Textarea fills all available space above the keyboard. */}
          <div className="flex min-h-0 flex-1 flex-col px-4 pt-3">
            <Textarea
              ref={taRef}
              value={draft}
              onChange={(e) => {
                const v = e.target.value;
                if (singleLine && v.includes("\n")) return;
                if (maxLength && v.length > maxLength) return;
                setDraft(v);
              }}
              placeholder={placeholder}
              className="min-h-0 flex-1 resize-none border-border/60 bg-card text-base leading-relaxed"
            />
            {maxLength ? (
              <p className="pt-1 text-right text-xs text-muted-foreground">
                {draft.length} / {maxLength}
              </p>
            ) : null}
          </div>

          <div className="flex gap-2 border-t border-border/60 p-3">
            <Button
              type="button"
              variant="ghost"
              onClick={handleCancel}
              className="flex-1"
            >
              {t("cancel")}
            </Button>
            <Button type="button" onClick={handleSave} className="flex-1">
              {t("save")}
            </Button>
          </div>
        </DrawerPrimitive.Content>
      </DrawerPrimitive.Portal>
    </DrawerPrimitive.Root>
  );
}
