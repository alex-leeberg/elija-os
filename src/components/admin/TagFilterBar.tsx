import { LucideDynamicIcon } from "@/components/admin/LucideDynamicIcon";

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
  /** Parent-set category cover for the child's choice drawer (auto when null). */
  coverAssetId?: string | null;
  coverUrl?: string | null;
  /** Resolved names: what the parent reads, what the child reads. */
  parentLabel?: string | null;
  kidLabel?: string | null;
  /** Own family values (`null` ⇒ the shared standard applies). */
  ownDisplayLabel?: string | null;
  ownKidLabel?: string | null;
  kidCoverPath?: string | null;
  /** Does the category appear on the child's choice screen? */
  kidVisible?: boolean;
  /** How many of `usageCount` activities the child can actually reach. */
  kidReach?: number;
};

export type TagFilterBarProps = {
  tags: AvailableTag[];
  /** `null` ⇒ "All". */
  selected: string | null;
  onSelect: (tag: string | null) => void;
  className?: string;
  /** Optional chip rendered inside the scroll area, BEFORE the tags,
   *  so it scrolls naturally with the tags instead of being pinned. */
  leadingChip?: React.ReactNode;
  /** Optional control pinned to the LEFT of the scroll area (e.g. search). */
  leadingControl?: React.ReactNode;
  /** Energy-cost filter chips rendered before the (blue) category tags. */
  energyChips?: React.ReactNode;
  /** Optional control pinned to the right of the scroll area. */
  trailingControl?: React.ReactNode;
  tone?: "default" | "ink";
};

export function TagFilterBar({
  tags,
  selected,
  onSelect,
  className,
  leadingChip,
  leadingControl,
  energyChips,
  trailingControl,
  tone = "default",
}: TagFilterBarProps) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      {leadingControl}
      <div className="editor-chip-scroller flex min-w-0 flex-1 flex-nowrap items-center gap-2 overflow-x-auto overflow-y-hidden whitespace-nowrap overscroll-x-contain touch-pan-x">
        {leadingChip}
        {tone === "default" ? energyChips : null}
        {tags.map((tag) => (
          <TagChip
            key={tag.tag}
            tag={tag}
            isActive={selected === tag.tag}
            tone={tone}
            onClick={() => onSelect(selected === tag.tag ? null : tag.tag)}
          />
        ))}
        {tone === "ink" ? energyChips : null}
      </div>
      {trailingControl}
    </div>
  );
}


/**
 * Category symbol slot — STRICT custom-icon mode: renders only the explicitly
 * assigned Lucide glyph. No auto-generated concept image or letter fallback.
 */
function TagSymbol({ tag }: { tag: AvailableTag }) {
  if (!tag.lucideIcon) return null;
  return (
    <span className="grid h-5 w-5 shrink-0 place-items-center overflow-hidden rounded-full bg-current/10">
      <LucideDynamicIcon name={tag.lucideIcon} className="h-4 w-4" fallback={null} />
    </span>
  );
}

function TagChip({
  tag,
  isActive,
  onClick,
  tone,
}: {
  tag: AvailableTag;
  isActive: boolean;
  onClick: () => void;
  tone: "default" | "ink";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isActive}
      title={`${tag.parentLabel ?? tag.tag} · ${tag.usageCount}`}
      className={cn(
        "inline-flex h-9 max-w-[11rem] shrink-0 items-center gap-1.5 rounded-full border pl-1.5 pr-3 text-sm font-semibold transition-colors",
        isActive
          ? "border-bright bg-bright text-bright-foreground shadow-sm"
          : tone === "ink"
            ? "border-foreground/20 bg-foreground/8 text-foreground hover:bg-foreground/15"
            : "border-border bg-background text-foreground hover:bg-accent",
      )}
    >
      <TagSymbol tag={tag} />
      <span className="truncate capitalize">{tag.parentLabel ?? tag.tag}</span>
      <span
        className={cn(
          "inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-sm font-bold leading-none",
          isActive
            ? "bg-bright-foreground/20 text-bright-foreground"
            : tone === "ink"
              ? "bg-foreground/12 text-muted-foreground"
              : "bg-muted text-muted-foreground",
        )}
      >
        {tag.usageCount}
      </span>
    </button>
  );
}

/** Single-select tag filter helper. `selected === null` ⇒ show all. */
export function matchesSingleTag(conceptTags: string[], selected: string | null): boolean {
  if (selected === null) return true;
  return conceptTags.includes(selected);
}
