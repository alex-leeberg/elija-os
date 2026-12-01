/**
 * TagChipRow — categories as a scrollable, multi-select chip lane with icons.
 *
 * Replaces the free-text tag field in the foreground: tapping is cheaper than
 * typing on a phone, and the icons make the lane readable at a glance. New
 * categories are still possible, but through a drawer (project pickers rule).
 *
 * Order rule: what is already chosen sits at the FRONT when the lane opens, so
 * nobody has to swipe to find out what is set. The order is frozen per opening
 * (`pinSelectedFirst` runs once) — tapping a chip must never make it jump.
 */
import { useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";

import { LucideDynamicIcon } from "@/components/admin/LucideDynamicIcon";
import { pinSelectedFirst } from "@elija-os/core/symbols/chipOrder";
import { cn } from "@/lib/utils";

import { ChipScroller } from "./EditorCard";

export const EDITOR_CHIP =
  "inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
export const EDITOR_CHIP_OFF = "bg-muted/60 text-slate-700 hover:bg-muted";
export const EDITOR_CHIP_ON = "bg-primary text-primary-foreground";

export type TagChipOption = { tag: string; lucideIcon?: string | null };

export function TagChipRow({
  value,
  options,
  onChange,
  i18n,
  alwaysOpen = false,
}: {
  /** Guided mode: every category visible, high-contrast grey chips. */
  alwaysOpen?: boolean;
  value: string[];
  options: ReadonlyArray<TagChipOption>;
  onChange: (tags: string[]) => void;
  i18n: {
    ariaLabel: string;
    add: string;
    addTitle: string;
    addDescription: string;
    addPlaceholder: string;
    create: string;
    showAll: string;
    showLess: string;
  };
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [expandedState, setExpanded] = useState(false);
  const expanded = alwaysOpen || expandedState;
  const chipOff = alwaysOpen
    ? "bg-slate-200 text-slate-900 ring-1 ring-slate-300 hover:bg-slate-300"
    : EDITOR_CHIP_OFF;
  const chipOn = alwaysOpen ? "bg-slate-900 text-white ring-1 ring-slate-900" : EDITOR_CHIP_ON;

  /* Snapshot of "what was selected when this lane appeared" — taken the first
     time options actually exist (they arrive with the family's data). */
  const selectedAtOpen = useRef<Set<string> | null>(null);

  const lane = useMemo(() => {
    const known = new Set(options.map((o) => o.tag));
    const all: TagChipOption[] = [
      ...value.filter((tag) => !known.has(tag)).map((tag) => ({ tag })),
      ...options,
    ];
    if (all.length === 0) return all;
    if (!selectedAtOpen.current) selectedAtOpen.current = new Set(value);
    const pinned = selectedAtOpen.current;
    return pinSelectedFirst(all, (option) => pinned.has(option.tag));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, value]);

  function toggle(tag: string) {
    onChange(value.includes(tag) ? value.filter((t) => t !== tag) : [...value, tag]);
  }

  function commit() {
    const tag = draft.trim().toLowerCase();
    if (!tag) return;
    if (!value.includes(tag)) onChange([...value, tag]);
    setDraft("");
    setAddOpen(false);
  }

  return (
    <>
      <ChipScroller ariaLabel={i18n.ariaLabel} wrap={expanded} className={alwaysOpen ? "pt-1" : undefined}>
        {lane.map((option) => {
          const active = value.includes(option.tag);
          return (
            <button
              key={option.tag}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(option.tag)}
              className={cn(EDITOR_CHIP, active ? chipOn : chipOff)}
            >
              {option.lucideIcon ? (
                <LucideDynamicIcon name={option.lucideIcon} className="h-4 w-4" />
              ) : null}
              <span className="capitalize">{option.tag}</span>
              {active ? <Check className="h-4 w-4" aria-hidden /> : null}
            </button>
          );
        })}
        {addOpen ? null : (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className={cn(EDITOR_CHIP, chipOff)}
          >
            <Plus className="h-4 w-4" aria-hidden />
            {i18n.add}
          </button>
        )}
      </ChipScroller>

      {/* Inline, not a nested drawer: a second portal sat outside the guided
          creator's focus trap / behind the editor drawer, so typing never worked. */}
      {addOpen ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commit();
              }
              if (event.key === "Escape") setAddOpen(false);
            }}
            placeholder={i18n.addPlaceholder}
            aria-label={i18n.addTitle}
            className="h-11 min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-4 text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <button
            type="button"
            onClick={commit}
            disabled={!draft.trim()}
            className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
          >
            {i18n.create}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft("");
              setAddOpen(false);
            }}
            aria-label="×"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-slate-200 text-slate-900"
          >
            ×
          </button>
        </div>
      ) : null}

      {lane.length > 3 && !alwaysOpen ? (
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          className="mt-1 inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold text-slate-700 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {expanded ? i18n.showLess : i18n.showAll}
          <ChevronDown
            className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")}
            aria-hidden
          />
        </button>
      ) : null}

    </>
  );
}
