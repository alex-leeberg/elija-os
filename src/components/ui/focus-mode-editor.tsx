import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useTranslation } from "react-i18next";
import { Check, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useVisualViewportBox } from "@/hooks/useVisualViewportBox";
import { cn } from "@/lib/utils";
import { DRAWER_LAYERS } from "@elija-os/core/ui/layers";

/**
 * FocusModeEditor — fullscreen text-editing surface anchored to the *visual*
 * viewport top.
 *
 * Two problems solved here:
 *
 * 1. Keyboard occlusion. A bottom-anchored drawer resolves `bottom: 0` against
 *    the layout viewport, which never shrinks for the on-screen keyboard. This
 *    surface adopts `visualViewport.offsetTop` + `height`, so it *is* the visible
 *    area and cannot be covered.
 * 2. Focus. A hand-rolled body portal sits outside Vaul's Radix FocusScope, so
 *    every tap on the field was pulled straight back into the drawer and iOS
 *    never opened the keyboard. Rendering as a real Radix Dialog makes this a
 *    stacked modal layer: Radix pauses the drawer's focus scope beneath us, and
 *    `onOpenAutoFocus` lets us focus the field inside the open tick — which is
 *    what iOS Safari requires to raise the keyboard.
 */
export type FocusModeEditorProps = {
  open: boolean;
  title: string;
  onCancel: () => void;
  onSave: () => void;
  saveLabel?: string;
  /** Footer hint (e.g. character counter). */
  footer?: ReactNode;
  children: ReactNode;
};

/** Fields inside the overlay carry this so we can focus them on open. */
export const FOCUS_MODE_FIELD_ATTR = "data-focus-mode-field";

export function FocusModeEditor({
  open,
  title,
  onCancel,
  onSave,
  saveLabel,
  footer,
  children,
}: FocusModeEditorProps) {
  const { t } = useTranslation("common");
  const box = useVisualViewportBox(open);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <Dialog.Portal>
        {/* design-lint-ok — fullscreen editing surface must fully obscure the
            drawer beneath it, including the area behind the keyboard. */}
        <Dialog.Overlay
          style={{ zIndex: DRAWER_LAYERS.focusEditor.overlay }}
          className="fixed inset-0 touch-none overscroll-none bg-background"
        />
        <Dialog.Content
          data-focus-mode-editor=""
          aria-describedby={undefined}
          // Focus the editable field in the same task as the open — the only
          // reliable way to get the iOS keyboard up.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            const surface = event.currentTarget as HTMLElement | null;
            const field = surface?.querySelector<HTMLTextAreaElement | HTMLInputElement>(
              `[${FOCUS_MODE_FIELD_ATTR}]`,
            );
            if (!field) return;
            field.focus();
            const end = field.value?.length ?? 0;
            try {
              field.setSelectionRange(end, end);
            } catch {
              /* input types that disallow selection */
            }
          }}
          onEscapeKeyDown={(event) => {
            // Don't let the drawer underneath close as well.
            event.preventDefault();
            onCancel();
          }}
          // Fullscreen surface: the only exits are X and Save.
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          style={{ top: box.top, left: box.left, height: box.height, zIndex: DRAWER_LAYERS.focusEditor.content }}
          className={cn(
            "fixed right-0 flex w-full flex-col overscroll-contain bg-background outline-none",
            // design-lint-ok — fullscreen editing surface, deliberately opaque.
          )}
        >
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
            <button
              type="button"
              onClick={onCancel}
              aria-label={t("cancel")}
              className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-accent"
            >
              <X className="size-5" />
            </button>
            <Dialog.Title className="min-w-0 flex-1 truncate text-center text-base font-semibold text-foreground">
              {title}
            </Dialog.Title>
            <Button
              type="button"
              onClick={onSave}
              size="sm"
              className="h-11 shrink-0 rounded-full px-4"
            >
              <Check className="mr-1.5 size-4" />
              {saveLabel ?? t("save")}
            </Button>
          </header>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden overscroll-none px-4 pb-0 pt-3">
            {children}
          </div>

          {footer ? (
            <div className="shrink-0 px-3 pb-2 pt-1 text-right text-sm text-muted-foreground">
              {footer}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
