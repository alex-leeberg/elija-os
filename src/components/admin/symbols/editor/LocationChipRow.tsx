/**
 * LocationChipRow — rooms as a scrollable chip lane instead of a nested
 * drawer-with-zone-groups. "Kein Ort" is the first chip, "+ Ort" the last one;
 * creating a room still happens inside a drawer, in the new card style.
 *
 * Order rule (same as categories): the chosen room sits at the front when the
 * lane opens, frozen for this opening so tapping never makes chips jump.
 */
import { useMemo, useRef, useState } from "react";
import { Ban, ChevronDown, MapPin, Plus } from "lucide-react";

import { LucideDynamicIcon } from "@/components/admin/LucideDynamicIcon";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { SmartInput } from "@/components/ui/smart-input";
import { pinSelectedFirst } from "@elija-os/core/symbols/chipOrder";
import { cn } from "@/lib/utils";

import { ChipScroller } from "./EditorCard";
import { EDITOR_CHIP, EDITOR_CHIP_OFF, EDITOR_CHIP_ON } from "./TagChipRow";

export type LocationChipOption<Zone extends string = string> = {
  id: string;
  label: string;
  zone: Zone;
  lucideIcon?: string | null;
};

export function LocationChipRow<Zone extends string>({
  value,
  options,
  zoneOrder,
  zoneLabels,
  onChange,
  onCreate,
  i18n,
}: {
  value: string;
  options: ReadonlyArray<LocationChipOption<Zone>>;
  zoneOrder: ReadonlyArray<Zone>;
  zoneLabels: Record<Zone, string>;
  onChange: (id: string) => void;
  onCreate: (label: string, zone: Zone) => Promise<string | null>;
  i18n: {
    ariaLabel: string;
    none: string;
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
  const [zone, setZone] = useState<Zone>(zoneOrder[0]!);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const selectedAtOpen = useRef<string | null>(null);
  const lane = useMemo(() => {
    if (options.length === 0) return options as ReadonlyArray<LocationChipOption<Zone>>;
    if (selectedAtOpen.current === null) selectedAtOpen.current = value;
    const pinned = selectedAtOpen.current;
    return pinSelectedFirst(options, (option) => option.id === pinned);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, value]);

  async function commit() {
    const label = draft.trim();
    if (!label) return;
    setBusy(true);
    try {
      const id = await onCreate(label, zone);
      if (id) onChange(id);
      setDraft("");
      setAddOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ChipScroller ariaLabel={i18n.ariaLabel} wrap={expanded}>
        <button
          type="button"
          aria-pressed={!value}
          onClick={() => onChange("")}
          className={cn(EDITOR_CHIP, !value ? EDITOR_CHIP_ON : EDITOR_CHIP_OFF)}
        >
          <Ban className="h-4 w-4" aria-hidden />
          {i18n.none}
        </button>
        {lane.map((option) => {
          const active = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? "" : option.id)}
              className={cn(EDITOR_CHIP, active ? EDITOR_CHIP_ON : EDITOR_CHIP_OFF)}
            >
              {option.lucideIcon ? (
                <LucideDynamicIcon name={option.lucideIcon} className="h-4 w-4" />
              ) : (
                <MapPin className="h-4 w-4" aria-hidden />
              )}
              {option.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className={cn(EDITOR_CHIP, EDITOR_CHIP_OFF)}
        >
          <Plus className="h-4 w-4" aria-hidden />
          {i18n.add}
        </button>
      </ChipScroller>

      {lane.length > 3 ? (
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

      <Drawer open={addOpen} onOpenChange={setAddOpen}>
        <DrawerContent>
          <DrawerHeader className="text-left">
            <DrawerTitle>{i18n.addTitle}</DrawerTitle>
            <DrawerDescription>{i18n.addDescription}</DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-3 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <SmartInput
              value={draft}
              onChange={(value) => setDraft(value)}
              placeholder={i18n.addPlaceholder}
              className="h-12 rounded-2xl text-base"
            />
            <ChipScroller>
              {zoneOrder.map((z) => (
                <button
                  key={z}
                  type="button"
                  aria-pressed={zone === z}
                  onClick={() => setZone(z)}
                  className={cn(EDITOR_CHIP, zone === z ? EDITOR_CHIP_ON : EDITOR_CHIP_OFF)}
                >
                  {zoneLabels[z]}
                </button>
              ))}
            </ChipScroller>
            <button
              type="button"
              onClick={() => void commit()}
              disabled={!draft.trim() || busy}
              className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground disabled:opacity-40"
            >
              {i18n.create}
            </button>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
