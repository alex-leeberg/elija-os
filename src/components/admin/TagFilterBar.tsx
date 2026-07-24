import { Image as ImageIcon, Type as TypeIcon, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";

import { LucideDynamicIcon } from "@/components/admin/LucideDynamicIcon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { TagDisplayMode } from "@/lib/preferences/useTagDisplayMode";
import { cn } from "@/lib/utils";

export type TagTopConcept = {
  conceptId: string;
  conceptKey: string;
  label: string;
  glyph: string;
  signedUrl: string | null;
};

export type AvailableTag = {
  tag: string;
  usageCount: number;
  top?: TagTopConcept | null;
  /** Saved Lucide icon name in lowercase kebab-case (e.g. "coffee"). */
  lucideIcon?: string | null;
};

export type TagFilterBarProps = {
  tags: AvailableTag[];
  /** `null` ⇒ "All". */
  selected: string | null;
  onSelect: (tag: string | null) => void;
  displayMode: TagDisplayMode;
  onDisplayModeChange?: (mode: TagDisplayMode) => void;
  className?: string;
  /** Optional chip rendered inside the scroll area, BEFORE the "All" chip,
   *  so it scrolls naturally with the tags instead of being pinned. */
  leadingChip?: React.ReactNode;
};

const MODE_LABEL: Record<TagDisplayMode, string> = {
  text: "Text labels",
  "auto-symbol": "Auto symbol",
  "custom-icon": "Custom icon",
};

export function TagFilterBar({
  tags,
  selected,
  onSelect,
  displayMode,
  onDisplayModeChange,
  className,
  leadingChip,
}: TagFilterBarProps) {
  const { t } = useTranslation("common");
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="hide-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-2 overflow-x-auto overflow-y-hidden whitespace-nowrap touch-pan-x">
        {leadingChip}
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={cn(
            "inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition-colors",
            selected === null
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-foreground hover:bg-accent",
          )}
        >
          {t("all")}
        </button>
        {tags.map((tag) => (
          <TagChip
            key={tag.tag}
            tag={tag}
            isActive={selected === tag.tag}
            displayMode={displayMode}
            onClick={() => onSelect(selected === tag.tag ? null : tag.tag)}
          />
        ))}
      </div>
      {onDisplayModeChange ? (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Tag display mode"
              title={`Tag display: ${MODE_LABEL[displayMode]}`}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-background text-muted-foreground hover:bg-accent"
            >
              {displayMode === "text" ? (
                <TypeIcon className="h-4 w-4" />
              ) : displayMode === "auto-symbol" ? (
                <ImageIcon className="h-4 w-4" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-48 p-2">
            <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Tag display
            </p>
            {(["text", "auto-symbol", "custom-icon"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onDisplayModeChange(m)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm",
                  displayMode === m ? "bg-accent font-semibold text-accent-foreground" : "hover:bg-accent/50",
                )}
              >
                {m === "text" ? (
                  <TypeIcon className="h-4 w-4" />
                ) : m === "auto-symbol" ? (
                  <ImageIcon className="h-4 w-4" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {MODE_LABEL[m]}
              </button>
            ))}
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}

function TagChip({
  tag,
  isActive,
  displayMode,
  onClick,
}: {
  tag: AvailableTag;
  isActive: boolean;
  displayMode: TagDisplayMode;
  onClick: () => void;
}) {
  // Text mode: pill-shaped chip with the tag label.
  if (displayMode === "text") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={isActive}
        className={cn(
          "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
          isActive
            ? "border-primary bg-primary text-primary-foreground"
            : "border-border bg-background text-foreground hover:bg-accent",
        )}
      >
        <span className="capitalize">{tag.tag}</span>
        <span
          className={cn(
            "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none",
            isActive ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground",
          )}
        >
          {tag.usageCount}
        </span>
      </button>
    );
  }

  // Custom-icon mode falls back per-chip to auto-symbol when no icon is set,
  // so the bar never shows a blank slot before the PO assigns icons.
  const useCustom = displayMode === "custom-icon" && !!tag.lucideIcon;

  return (
    <button
      type="button"
      onClick={onClick}
      title={`${tag.tag} · ${tag.usageCount}`}
      aria-label={`Filter by ${tag.tag} (${tag.usageCount})`}
      aria-pressed={isActive}
      className={cn(
        "relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors",
        "bg-zinc-100 border-zinc-300 text-zinc-900",
        "dark:bg-white/90 dark:text-blue-950 dark:border-transparent dark:shadow-sm",
        isActive ? "ring-2 ring-primary/50 border-primary" : "hover:opacity-90",
      )}
    >
      <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full">
        {useCustom ? (
          <LucideDynamicIcon
            name={tag.lucideIcon ?? undefined}
            className="h-5 w-5"
            fallback={<span aria-hidden className="text-base leading-none">{tag.top?.glyph ?? "□"}</span>}
          />
        ) : tag.top?.signedUrl ? (
          <img
            src={tag.top.signedUrl}
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
        ) : (
          <span aria-hidden className="text-base leading-none">
            {tag.top?.glyph ?? "□"}
          </span>
        )}
      </span>
    </button>
  );
}

/** Single-select tag filter helper. `selected === null` ⇒ show all. */
export function matchesSingleTag(conceptTags: string[], selected: string | null): boolean {
  if (selected === null) return true;
  return conceptTags.includes(selected);
}
