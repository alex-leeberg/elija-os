import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Cog, Pause, RefreshCcw } from "lucide-react";

import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { IconChip } from "@/components/ui/icon-chip";
import { cn } from "@/lib/utils";

import { TemplateAutoUpdateDrawer } from "./TemplateAutoUpdateDrawer";
import { useTemplateAutoUpdates } from "./useTemplateAutoUpdates";

/** Brain Board entry: rule-based, so it lives in the executive lane. */
export function TemplateAutoUpdateBrainCard({ toneClass }: { toneClass?: string }) {
  const { t } = useTranslation(["planner", "brainboard"]);
  const { state, setMode } = useTemplateAutoUpdates();
  const [open, setOpen] = useState(false);
  const unseen = state?.unseenCount ?? 0;
  const enabled = Boolean(state && state.mode !== "off");
  return (
    <>
      <article className={cn("agent-board-card agent-board-module flex min-h-[112px] w-full flex-col justify-between gap-3 rounded-2xl border p-3 text-left", toneClass)}>
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <Button variant="ghost" onClick={() => setOpen(true)} className="h-auto min-h-11 min-w-0 justify-start gap-2 whitespace-normal p-0 text-left text-foreground hover:bg-transparent">
            <IconChip size="md" tone="brown" className="agent-board-module-icon shrink-0">
              <RefreshCcw aria-hidden />
            </IconChip>
            <span className="min-w-0">
              <span className="block text-base font-semibold leading-snug text-foreground">{t("planner:autoUpdate.brainCard")}</span>
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-sm font-medium text-muted-foreground">
                <Cog className="h-3 w-3" aria-hidden />
                {t("brainboard:card.execRule")}
              </span>
            </span>
          </Button>
          <AsyncButton
            variant="ghost"
            role="switch"
            aria-checked={enabled}
            aria-label={t("brainboard:card.toggleAria", { name: t("planner:autoUpdate.brainCard") })}
            disabled={!state}
            onClick={() => setMode(enabled ? "off" : "standard")}
            className="min-h-11 min-w-11 p-1 text-foreground"
          >
            <span aria-hidden className={cn("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent transition-colors", enabled ? "bg-primary" : "bg-input")}>
              <span className={cn("block h-4 w-4 rounded-full bg-background shadow-sm transition-transform", enabled ? "translate-x-4" : "translate-x-0")} />
            </span>
          </AsyncButton>
        </header>
        <Button variant="ghost" onClick={() => setOpen(true)} className="h-auto min-h-11 w-full flex-wrap justify-start gap-2 whitespace-normal p-0 text-left text-muted-foreground hover:bg-transparent">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-sm font-semibold text-foreground">
            {enabled ? <RefreshCcw className="h-3 w-3" aria-hidden /> : <Pause className="h-3 w-3" aria-hidden />}
            {t(enabled ? "planner:autoUpdate.enabled" : "planner:autoUpdate.paused")}
          </span>
          <span className="text-sm text-muted-foreground">
            {unseen ? t("planner:autoUpdate.brainCardNew", { count: unseen }) : t("planner:autoUpdate.brainCardNone")}
          </span>
        </Button>
      </article>
      <TemplateAutoUpdateDrawer open={open} onOpenChange={setOpen} />
    </>
  );
}
