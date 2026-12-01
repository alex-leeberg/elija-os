/**
 * DayNutritionBox / DayHealthBox — the day's own summary, in the language of
 * the Energy card.
 *
 * Everything the day recorded shows up twice on purpose: as a pill at the card
 * it belongs to (so the story stays readable) and once more collected here, so
 * a parent can answer "what did he eat today?" without scrolling the plan. This
 * is also where entries land that belong to no activity at all — added later
 * through the "Brain +" button.
 */
import { useState } from "react";
import { Apple, HeartPulse } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  HEALTH_LOG_KINDS,
  NUTRITION_LOG_KINDS,
  belongsInHealthLogBox,
  summarizeDayLogChips,
  type DayLogChip,
} from "@elija-os/core/dayFeed/logChip";
import { DayLogPill } from "@/components/live/DayLogChips";
import { CompactExpandButton } from "@/components/live/CompactExpandButton";
import { BrainPlusChip } from "@/components/live/BrainPlusChip";
import { GlassPanel } from "@/components/ui/glass-panel";
import { cn } from "@/lib/utils";





function DayLogBox({
  title,
  icon,
  chips,
  onOpen,
  onAdd,
  emptyHint,
  surface,
}: {
  title: string;
  icon: React.ReactNode;
  chips: DayLogChip[];
  onOpen?: (chip: DayLogChip) => void;
  onAdd?: () => void;
  emptyHint: string;
  surface: "dark" | "light";
}) {
  const { t } = useTranslation(["live"]);
  const [expanded, setExpanded] = useState(false);
  const summaries = summarizeDayLogChips(chips);
  const collapsible = chips.length > 3;
  const railEntries = summaries.length
    ? summaries.map((summary) => ({ chip: summary.chips[summary.chips.length - 1], count: summary.count }))
    : chips.map((chip) => ({ chip, count: 1 }));
  return (
    <GlassPanel tone={surface === "light" ? "slate" : "ink"} className={surface === "dark" ? "ink-tokens min-w-0 max-w-full overflow-hidden p-4" : "min-w-0 max-w-full overflow-hidden p-4"}>
      <div className="mb-2 flex min-h-11 min-w-0 flex-wrap items-center gap-2">
        {onAdd ? <BrainPlusChip kind={null} bare icon={icon} onClick={onAdd} /> : (
           <span className={surface === "dark" ? "glass-chip flex h-11 w-11 items-center justify-center rounded-full text-foreground ring-1 ring-border" : "glass-chip flex h-11 w-11 items-center justify-center rounded-full text-foreground ring-1 ring-border"}>{icon}</span>
        )}
         <h3 className="min-w-0 flex-1 text-base font-semibold text-foreground">{title}</h3>
         <span className={surface === "dark" ? "ml-auto rounded-full bg-card/15 px-2 py-0.5 text-sm font-semibold tabular-nums text-foreground" : "ml-auto rounded-full bg-muted px-2 py-0.5 text-sm font-semibold tabular-nums text-foreground"}>
          {chips.length}
        </span>
        {collapsible ? <CompactExpandButton expanded={expanded} onClick={() => setExpanded((value) => !value)} expandLabel={t("live:dayLog.expand")} collapseLabel={t("live:dayLog.collapse")} className="text-primary hover:text-primary" /> : null}
      </div>
      {chips.length === 0 ? (
        <p className="text-base text-muted-foreground">{emptyHint}</p>
      ) : (
        <div className="space-y-2">
          <div className="flex min-w-0 max-w-full snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label={title}>
            {railEntries.map(({ chip, count }) => chip ? (
              <span key={`${chip.id}:${count}`} className="shrink-0 snap-start">
                <DayLogPill chip={chip} count={count} compact onClick={() => count > 1 ? setExpanded(true) : onOpen?.(chip)} />
              </span>
            ) : null)}
          </div>
          {expanded ? (
            <ul className="flex flex-col gap-2">
              {chips.map((chip) => <li key={chip.id} className="flex"><DayLogPill chip={chip} onClick={() => onOpen?.(chip)} /></li>)}
            </ul>
          ) : null}
        </div>
      )}
    </GlassPanel>
  );
}

export function DayLogBoxes({
  chips,
  onOpen,
  onAdd,
  surface = "dark",
}: {
  chips: DayLogChip[];
  onOpen?: (chip: DayLogChip) => void;
  onAdd?: (kind: "food" | "health") => void;
  surface?: "dark" | "light";
}) {
  const { t } = useTranslation(["live"]);
  const food = chips.filter((chip) => NUTRITION_LOG_KINDS.includes(chip.kind));
  const health = chips.filter((chip) => HEALTH_LOG_KINDS.includes(chip.kind) && belongsInHealthLogBox(chip));
  const hasBoth = food.length > 0 && health.length > 0;
  if (!food.length && !health.length) return null;
  return (
    <div className={cn("mt-3 grid min-w-0 max-w-full gap-3", hasBoth && "sm:grid-cols-2")}>
      {food.length ? (
        <DayLogBox
          title={t("live:dayLog.nutritionToday")}
          icon={<Apple className="h-5 w-5" aria-hidden />}
          chips={food}
          onOpen={onOpen}
          onAdd={onAdd ? () => onAdd("food") : undefined}
          emptyHint={t("live:dayLog.emptyNutrition")}
          surface={surface}
        />
      ) : null}
      {health.length ? (
        <DayLogBox
          title={t("live:dayLog.healthToday")}
          icon={<HeartPulse className="h-5 w-5" aria-hidden />}
          chips={health}
          onOpen={onOpen}
          onAdd={onAdd ? () => onAdd("health") : undefined}
          emptyHint={t("live:dayLog.emptyHealth")}
          surface={surface}
        />
      ) : null}
    </div>
  );
}
