import { useMemo, useState } from "react";

import {
  LucideDynamicIcon,
  SAFE_TAG_ICONS,
  type TagIconName,
} from "@/components/admin/LucideDynamicIcon";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type IconPickerDrawerProps = {
  value: string;
  onChange: (name: string) => void;
  /** Icon allowlist; defaults to the curated tag-icon set. */
  iconSet?: ReadonlyArray<TagIconName>;
  /** Drawer title. */
  title?: string;
  /** Optional fallback glyph rendered in the trigger when value is not a Lucide name. */
  fallbackGlyph?: string;
  className?: string;
  triggerClassName?: string;
};

/**
 * Generalized picker that ALWAYS opens inside a Vaul drawer (mobile + desktop)
 * so it never gets clipped by viewport edges. Use this in place of any popover
 * picker. The selected value is a kebab-case Lucide icon name (see
 * `LucideDynamicIcon`'s allowlist) or a free-form fallback glyph.
 */
export function IconPickerDrawer({
  value,
  onChange,
  iconSet = SAFE_TAG_ICONS,
  title = "Pick icon",
  fallbackGlyph,
  className,
  triggerClassName,
}: IconPickerDrawerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return iconSet;
    return iconSet.filter((n) => n.includes(q));
  }, [iconSet, query]);

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <button
          type="button"
          aria-label="Pick icon"
          className={cn(
            "inline-flex h-12 w-16 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-blue-700 dark:bg-blue-900 dark:text-zinc-100 dark:hover:bg-blue-800",
            triggerClassName,
          )}
        >
          <LucideDynamicIcon
            name={value}
            className="h-6 w-6"
            fallback={
              <span className="text-2xl leading-none">
                {fallbackGlyph ?? (value || "□")}
              </span>
            }
          />
        </button>
      </DrawerTrigger>
      <DrawerContent
        className={cn(
          "flex max-h-[80dvh] flex-col overscroll-contain",
          className,
        )}
      >
        <div className="flex shrink-0 flex-col gap-2 border-b border-border px-4 pb-3 pt-2">
          <DrawerTitle className="text-base font-semibold">{title}</DrawerTitle>
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search icons…"
            className="h-10"
          />
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-4">
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
            {filtered.map((name) => {
              const active = name === value;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    onChange(name);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-md text-foreground transition-colors hover:bg-accent",
                    active && "bg-primary/10 ring-2 ring-primary",
                  )}
                  aria-label={`Use ${name}`}
                  title={name}
                >
                  <LucideDynamicIcon name={name} className="h-5 w-5" />
                </button>
              );
            })}
            {filtered.length === 0 ? (
              <p className="col-span-full px-2 py-6 text-center text-sm text-muted-foreground">
                No icons match “{query}”.
              </p>
            ) : null}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
