import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Cog, Pause, Sprout } from "lucide-react";

import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { IconChip } from "@/components/ui/icon-chip";
import { cn } from "@/lib/utils";

import { TemplateLearningDrawer } from "./TemplateLearningDrawer";
import { useTemplateLearning } from "./useTemplateLearning";

/** Brain Board entry for "templates learn from lived days" — rule-based, executive lane. */
export function TemplateLearningBrainCard({ toneClass }: { toneClass?: string }) {
  const { t } = useTranslation(["planner", "brainboard"]);
  const { state, setEnabled } = useTemplateLearning();
  const [open, setOpen] = useState(false);
  const enabled = Boolean(state?.enabled);
  const learned = state?.learned.length ?? 0;
  // A weekday counts as covered when an everyday template of its own exists
  // (the parent's or a learned one); borrowed neighbours do not count.
  const covered =
    state?.week.filter((w) => w.regular.status === "own" || w.regular.status === "learned").length ?? 0;
  return (
    <>
      <article
        className={cn(
          "agent-board-card agent-board-module flex min-h-[112px] w-full flex-col justify-between gap-3 rounded-2xl border p-3 text-left",
          toneClass,
        )}
      >
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <Button
            variant="ghost"
            onClick={() => setOpen(true)}
            className="h-auto min-h-11 min-w-0 justify-start gap-2 whitespace-normal p-0 text-left text-foreground hover:bg-transparent"
          >
            <IconChip size="md" tone="green" className="agent-board-module-icon shrink-0">
              <Sprout aria-hidden />
            </IconChip>
            <span className="min-w-0">
              <span className="block text-base font-semibold leading-snug text-foreground">
                {t("planner:learning.brainCard")}
              </span>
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
            aria-label={t("brainboard:card.toggleAria", { name: t("planner:learning.brainCard") })}
            disabled={!state}
            onClick={() => setEnabled(!enabled)}
            errorToast={t("planner:learning.toggleFailed")}
            className="min-h-11 min-w-11 p-1 text-foreground"
          >
            <span
              aria-hidden
              className={cn(
                "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent transition-colors",
                enabled ? "bg-primary" : "bg-input",
              )}
            >
              <span
                className={cn(
                  "block h-4 w-4 rounded-full bg-background shadow-sm transition-transform",
                  enabled ? "translate-x-4" : "translate-x-0",
                )}
              />
            </span>
          </AsyncButton>
        </header>
        <Button
          variant="ghost"
          onClick={() => setOpen(true)}
          className="h-auto min-h-11 w-full flex-wrap justify-start gap-2 whitespace-normal p-0 text-left text-muted-foreground hover:bg-transparent"
        >
          {/* Same status language as every other Brain Board agent. */}
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-semibold",
              enabled ? "bg-emerald-500/15 text-emerald-700" : "bg-muted text-muted-foreground",
            )}
          >
            {enabled ? (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
            ) : (
              <Pause className="h-3 w-3" aria-hidden />
            )}
            {t(enabled ? "brainboard:status.active" : "planner:learning.paused")}
          </span>
          <span className="text-sm text-muted-foreground">
            {!state
              ? t("planner:learning.brainCardNone")
              : learned
                ? t("planner:learning.brainCardCoverageLearned", { covered, count: learned })
                : t("planner:learning.brainCardCoverage", { covered })}
          </span>
        </Button>
      </article>
      <TemplateLearningDrawer open={open} onOpenChange={setOpen} />
    </>
  );
}
