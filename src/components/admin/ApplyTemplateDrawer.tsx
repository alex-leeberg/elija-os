import { LocalizedLabel } from "@/components/i18n/LocalizedLabel";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

export type TemplateBlock = {
  id?: string;
  label?: string;
  isRoutine?: boolean;
  parentItemId?: string | null;
};

export type ApplyTemplateOption = {
  id: string;
  name: string;
  blocks: Array<TemplateBlock | unknown>;
};

type Props = {
  templates: ApplyTemplateOption[];
  /** Async apply handler — must resolve only AFTER the UI has refreshed
   *  (parent owns the `await timelineRef.current?.refresh()` chain). */
  onApply: (templateId: string, templateName: string) => Promise<unknown>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Routines = top-level isRoutine blocks. Tasks = everything else. */
function summarize(blocks: Array<TemplateBlock | unknown>): { routines: number; tasks: number } {
  let routines = 0;
  let tasks = 0;
  for (const raw of blocks) {
    const b = (raw ?? {}) as TemplateBlock;
    if (b.isRoutine && !b.parentItemId) routines += 1;
    else tasks += 1;
  }
  return { routines, tasks };
}

/**
 * Mobile-first bottom drawer for picking a day template to apply.
 * - Vertical list of large, tappable buttons (Core rule: pickers use Vaul Drawer).
 * - Sorted alphabetically by name (case-insensitive).
 * - Pending tap: that row spins, all others are disabled, drawer is not dismissible.
 * - Closes automatically after `onApply` resolves (parent awaits the UI refresh).
 */
export function ApplyTemplateDrawer({ templates, onApply, open, onOpenChange }: Props) {
  const { t } = useTranslation(["live"]);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const sorted = useMemo(
    () =>
      templates
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
    [templates],
  );

  const busy = pendingId !== null;

  async function handleTap(tpl: ApplyTemplateOption) {
    if (busy) return;
    setPendingId(tpl.id);
    try {
      await onApply(tpl.id, tpl.name);
      onOpenChange(false);
    } catch (err) {
      // Phase 2 Bug 2 — surface the real RPC error before the drawer
      // unmounts so silent failures (e.g. insert-count-mismatch) become
      // visible. Parent may also toast; sonner dedupes near-identical
      // toasts so a double-toast is harmless.
      const message =
        err instanceof Error ? err.message : typeof err === "string" ? err : "apply failed";
      // dynamic import keeps sonner out of the SSR tree if the drawer
      // is rendered server-side; safe in client-only contexts too.
      const { toast } = await import("sonner");
      toast.error(`Template apply failed: ${message}`);
    } finally {
      setPendingId(null);
    }
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (busy && !next) return; // block dismiss while pending
        onOpenChange(next);
      }}
      dismissible={!busy}
    >
      <DrawerContent className="max-h-[90vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            {t("live:applyDialog.title")}
          </DrawerTitle>
          <DrawerDescription>{t("live:applyDialog.wipeWarning")}</DrawerDescription>
        </DrawerHeader>

        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {sorted.length === 0 ? (
            <p className="rounded-md bg-muted px-3 py-6 text-center text-sm text-muted-foreground">
              {t("live:engine.noTemplates")}
            </p>
          ) : (
            <ul className="space-y-2">
              {sorted.map((tpl) => {
                const { routines, tasks } = summarize(tpl.blocks);
                const isThisPending = pendingId === tpl.id;
                const disabled = busy && !isThisPending;
                return (
                  <li key={tpl.id}>
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      disabled={disabled || (routines === 0 && tasks === 0)}
                      onClick={() => void handleTap(tpl)}
                      className={cn(
                        "h-auto w-full justify-between gap-3 whitespace-normal py-4 text-left",
                        isThisPending && "border-transparent bg-bright/5 ring-1 ring-bright/30",
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate text-base font-medium">
                        <LocalizedLabel entity="day_template" id={tpl.id} text={tpl.name} />
                      </span>
                      {isThisPending ? (
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          {t("live:applyDialog.applying")}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-sm font-semibold text-muted-foreground">
                          {t("live:applyDialog.breakdownShort", {
                            routines,
                            tasks,
                          })}
                        </span>
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <DrawerFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {t("live:applyDialog.cancel")}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
