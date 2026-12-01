/**
 * SegmentedTabs — one mobile-safe tab bar for every workbench.
 *
 * Fixed-column grids crush multi-word labels ("Meta-Studie", "Whitepaper") at
 * 393px. This is a single swipeable row instead: pills never shrink, the
 * scrollbar is hidden, and the active pill scrolls itself into view so a swipe
 * never loses the selection. From `sm:` up the row simply centres.
 *
 * Keyboard: a real tablist, so arrow keys / Home / End move the selection with
 * a roving tabindex (index math in `@elija-os/core/ui/tabKeys`).
 */

import { useEffect, useRef, type ComponentType } from "react";

import { cn } from "@/lib/utils";
import { nextTabIndex } from "@elija-os/core/ui/tabKeys";

export type SegmentedTab<T extends string> = {
  value: T;
  label: string;
  icon?: ComponentType<{ className?: string }>;
};

export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  tabs: readonly SegmentedTab<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [value]);

  const currentIndex = Math.max(
    tabs.findIndex((tab) => tab.value === value),
    0,
  );

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const next = nextTabIndex(event.key, currentIndex, tabs.length);
    if (next === null) return;
    event.preventDefault();
    const target = tabs[next];
    if (!target) return;
    onChange(target.value);
    // Focus follows selection, as an ARIA tablist expects.
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons?.[next]?.focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      aria-orientation="horizontal"
      onKeyDown={onKeyDown}
      className={cn(
        "no-scrollbar mx-auto flex max-w-3xl snap-x snap-mandatory gap-1 overflow-x-auto rounded-3xl bg-muted p-1 sm:justify-center sm:overflow-visible",
        className,
      )}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            ref={active ? activeRef : undefined}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.value)}
            className={cn(
              "min-h-11 shrink-0 snap-center rounded-3xl px-3 py-1.5 text-xs font-semibold uppercase tracking-wide whitespace-nowrap transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              active ? "cms-button" : "text-muted-foreground",
            )}
          >
            <span className="flex flex-col items-center gap-0.5">
              {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
              <span>{tab.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
