/**
 * SetFilterBar.tsx — scrollable, multi-select tier filter for the Theme Store.
 *
 * Mobile-first: a single horizontally scrolling row of pills, no dropdown, no
 * tooltip. `Flagged` only appears for the founder.
 */

import { BadgeCheck, Flag, Globe2, Lock } from "lucide-react";
import { useTranslation } from "react-i18next";

import { PillButton } from "./ui/Pill";

export type SetFilterKey = "official" | "community" | "private" | "flagged";

export const BASE_SET_FILTERS: SetFilterKey[] = ["official", "community", "private"];

const ICONS = {
  official: BadgeCheck,
  community: Globe2,
  private: Lock,
  flagged: Flag,
} as const;

const TONES = {
  official: "primary",
  community: "success",
  private: "neutral",
  flagged: "destructive",
} as const;

export function SetFilterBar({
  selected,
  onToggle,
  showFlagged,
  counts,
}: {
  selected: SetFilterKey[];
  onToggle: (key: SetFilterKey) => void;
  showFlagged: boolean;
  counts: Partial<Record<SetFilterKey, number>>;
}) {
  const { t } = useTranslation(["symbols"]);
  const keys: SetFilterKey[] = showFlagged ? [...BASE_SET_FILTERS, "flagged"] : BASE_SET_FILTERS;

  return (
    <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 no-scrollbar">
      {keys.map((key) => {
        const active = selected.includes(key);
        const Icon = ICONS[key];
        return (
          <PillButton
            key={key}
            tone={TONES[key]}
            active={active}
            onClick={() => onToggle(key)}
            className="snap-start"
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
            <span>{t(`symbols:store.filters.${key}`)}</span>
            <span className={active ? "text-sm font-bold opacity-80" : "text-sm font-bold opacity-70"}>
              {counts[key] ?? 0}
            </span>
          </PillButton>
        );
      })}
    </div>
  );
}
