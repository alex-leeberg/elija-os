/**
 * DayLogChips — what the day recorded, filed at the card it belongs to.
 *
 * The log is a FOOTNOTE to the plan, never a second message stream: one single
 * line that scrolls sideways, with one brain sign on the left — in the same
 * place and the same tone as the estimated duration on the activity card. The
 * pills to its right carry only the facts: picture (or fallback icon), word,
 * and an optional measured amount.
 *
 * Only a real burst offers "show more", exactly like the child's sentences.
 * Live and History render this one component, so a change here lands in both.
 */
import { useState } from "react";
import {
  Apple,
  FileText,
  type LucideIcon,
  Moon,
  Pill,
  Scale,
  Stethoscope,
  StickyNote,
  Toilet,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { bowelKeyToStep } from "@elija-os/core/autolog/bowel";

import {
  groupDayLogChips,
  type DayLogChip,
  type DayLogKind,
} from "@elija-os/core/dayFeed/logChip";
import { BrainPlusChip } from "@/components/live/BrainPlusChip";
import { CompactExpandButton } from "@/components/live/CompactExpandButton";
import { cn } from "@/lib/utils";

const ICONS: Record<DayLogKind, LucideIcon> = {
  food: Apple,
  weight: Scale,
  medication: Pill,
  sleep: Moon,
  bowel: Toilet,
  note: StickyNote,
  document: FileText,
  health: Stethoscope,
};

/** Toilet rows store a language-free key; everything else shows its stored value. */
export function dayLogValueLabel(chip: DayLogChip, t: (key: string) => string): string | null {
  if (chip.kind === "bowel") {
    const step = bowelKeyToStep(chip.value ?? null) ?? (chip.valueNumeric && chip.valueNumeric >= 1 && chip.valueNumeric <= 3 ? chip.valueNumeric : null);
    if (step) return t(`live:autolog.scale.bowel.${step}.label`);
  }
  return chip.value ?? null;
}

function ChipFace({ chip }: { chip: DayLogChip }) {
  const Icon = ICONS[chip.kind] ?? StickyNote;
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-sky-100 text-sky-900 ring-1 ring-sky-900/15">
      {chip.imageUrl ? (
        <img src={chip.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <Icon className="h-4 w-4" aria-hidden />
      )}
    </span>
  );
}

/**
 * THE log pill. Used under the card and in the day boxes, so both surfaces stay
 * one design — no brain inside, that sign stands once on the left of the row.
 */
export function DayLogPill({
  chip,
  count,
  compact = false,
  onClick,
}: {
  chip: DayLogChip;
  /** Shown as "× 4" when several identical entries are grouped. */
  count?: number;
  compact?: boolean;
  onClick?: () => void;
}) {
  const { t } = useTranslation(["live"]);
  const value = dayLogValueLabel(chip, t);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "focus-ring flex min-h-11 w-fit max-w-full items-center gap-1.5 rounded-full bg-white/92 px-2 text-left ring-1 ring-slate-900/15 backdrop-blur-sm transition-colors hover:bg-white",
        compact ? "shrink-0" : null,
      )}
    >
      <ChipFace chip={chip} />
      <span className="truncate text-base font-medium text-slate-800">{chip.kind === "bowel" ? t("live:autolog.chip.bowel") : chip.label}</span>
      {count && count > 1 ? (
        <span className="shrink-0 rounded-full bg-sky-900/10 px-2 py-0.5 text-sm font-semibold tabular-nums text-sky-900">
          ×&nbsp;{count}
        </span>
      ) : null}
      {value ? (
        <span className="shrink-0 rounded-full bg-slate-900/8 px-2 py-0.5 text-sm font-semibold tabular-nums text-slate-700">
          {value}
        </span>
      ) : null}
    </button>
  );
}

export function DayLogChips({
  chips,
  onOpen,
  onAddLog,
}: {
  chips: DayLogChip[];
  /** Parent taps a pill to correct or remove the entry. */
  onOpen?: (chip: DayLogChip) => void;
  /** Tapping the brain at the head of the row adds another entry. */
  onAddLog?: () => void;
}) {
  const { t, i18n } = useTranslation(["live"]);
  const [expanded, setExpanded] = useState(false);
  if (!chips.length) return null;
  const group = groupDayLogChips(chips, { expanded });

  const pill = (chip: DayLogChip, compact: boolean) => (
    <DayLogPill
      key={chip.id}
      chip={chip}
      compact={compact}
      onClick={() => (onOpen ? onOpen(chip) : setExpanded((open) => !open))}
    />
  );

  return (
    <div className="my-1 min-w-0 space-y-1" lang={i18n.language}>
        {group.layout === "rail" ? (
          <div
            className="flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="list"
            aria-label={t("live:dayLog.railLabel")}
          >
            {onAddLog ? <BrainPlusChip kind={null} bare onClick={onAddLog} /> : null}
            {group.chips.map((chip) => (
              <span key={chip.id} role="listitem" className="contents snap-start">
                {pill(chip, true)}
              </span>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1">{onAddLog ? <BrainPlusChip kind={null} bare onClick={onAddLog} /> : null}{group.chips.map((chip) => pill(chip, false))}</div>
        )}

        {group.collapsible ? (
          <CompactExpandButton expanded={expanded} onClick={() => setExpanded((open) => !open)} expandLabel={t("live:dayLog.expand")} collapseLabel={t("live:dayLog.collapse")} className="text-muted-foreground hover:text-foreground" />
        ) : null}
    </div>
  );
}
