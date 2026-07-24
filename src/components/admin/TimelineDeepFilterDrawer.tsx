/**
 * Phase 3 — Deep filter drawer.
 *
 * Opens from the small `Settings2` gear next to an active numeric tag (e.g.
 * Sleep, Mood). Lets the PO pick an operator (>, <, =, ≥, ≤) and a numeric
 * threshold via `NumberDrawerField`. Vaul drawer per the global "pickers
 * always open in a Drawer" rule.
 */
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { cn } from "@/lib/utils";
import type { ActiveCondition, FilterOp, TagDef } from "@/lib/timeline/tagRegistry";

const OP_LABEL: Record<FilterOp, string> = {
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  eq: "=",
};

const ALL_OPS: FilterOp[] = ["lt", "lte", "eq", "gte", "gt"];

export function TimelineDeepFilterDrawer({
  open,
  onOpenChange,
  tag,
  current,
  onApply,
  onClear,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tag: TagDef | null;
  current: ActiveCondition | null;
  onApply: (cond: ActiveCondition) => void;
  onClear: () => void;
}) {
  const [op, setOp] = useState<FilterOp>(current?.op ?? "gte");
  const [value, setValue] = useState<number>(current?.value ?? (tag?.min ?? 0));

  useEffect(() => {
    if (!open) return;
    setOp(current?.op ?? "gte");
    setValue(current?.value ?? (tag?.min ?? 0));
  }, [open, current, tag]);

  if (!tag) return null;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[80vh]">
        <DrawerHeader>
          <DrawerTitle>{`Filter ${tag.label}`}</DrawerTitle>
        </DrawerHeader>

        <div className="flex flex-col gap-4 px-4 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            {ALL_OPS.map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => setOp(o)}
                className={cn(
                  "h-9 min-w-10 rounded-md border px-3 text-sm font-semibold transition-colors",
                  op === o
                    ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                    : "border-border bg-card text-foreground hover:bg-muted/60",
                )}
                aria-pressed={op === o}
                aria-label={`Operator ${OP_LABEL[o]}`}
              >
                {OP_LABEL[o]}
              </button>
            ))}
          </div>

          <NumberDrawerField
            variant="integer"
            value={value}
            onChange={(v) => setValue(typeof v === "number" ? v : Number(v ?? 0))}
            label={tag.label}
            min={tag.min}
            max={tag.max}
            step={tag.step}
            unit={tag.unit}
            clearable={false}
          />
        </div>

        <DrawerFooter className="flex-row gap-2">
          <Button
            type="button"
            variant="ghost"
            className="flex-1"
            onClick={() => {
              onClear();
              onOpenChange(false);
            }}
          >
            Clear
          </Button>
          <Button
            type="button"
            className="flex-1"
            onClick={() => {
              onApply({ tagId: tag.id, op, value });
              onOpenChange(false);
            }}
          >
            Apply
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
