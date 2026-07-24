import { useMemo, useState } from "react";
import { ChevronDown, MapPin, Plus } from "lucide-react";

import {
  DrawerNestedRoot,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerTrigger,
} from "@/components/ui/drawer";

export type LocationOption = {
  id: string;
  label: string;
  zone: string;
};

type Props<Z extends string> = {
  value: string;
  onChange: (id: string) => void;
  locations: LocationOption[];
  zoneOrder: readonly Z[];
  zoneLabels: Record<Z, string>;
  /** Returns the created id; component will auto-select it. */
  onCreate: (label: string, zone: Z) => Promise<string | null>;
  i18n: {
    label: string;
    none: string;
    placeholder: string;
    drawerTitle: string;
    drawerDescription: string;
    addLocation: string;
    newLabelPlaceholder: string;
    create: string;
    cancel: string;
  };
};

export function LocationDrawerField<Z extends string>({
  value,
  onChange,
  locations,
  zoneOrder,
  zoneLabels,
  onCreate,
  i18n,
}: Props<Z>) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newZone, setNewZone] = useState<Z>(zoneOrder[0]);
  const [busy, setBusy] = useState(false);

  const grouped = useMemo(() => {
    const map = new Map<string, LocationOption[]>();
    for (const loc of locations) {
      const k = loc.zone;
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(loc);
    }
    return zoneOrder
      .map((z) => ({ zone: z, items: (map.get(z) ?? []).slice().sort((a, b) => a.label.localeCompare(b.label)) }))
      .filter((g) => g.items.length > 0);
  }, [locations, zoneOrder]);

  const selected = locations.find((l) => l.id === value) ?? null;

  async function handleCreate() {
    const label = newLabel.trim();
    if (!label || busy) return;
    setBusy(true);
    try {
      const id = await onCreate(label, newZone);
      if (id) {
        onChange(id);
        setNewLabel("");
        setAdding(false);
        setOpen(false);
      }
    } finally {
      setBusy(false);
    }
  }

  function selectId(id: string) {
    onChange(id);
    setOpen(false);
  }

  return (
    <DrawerNestedRoot open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <button
          type="button"
          className="flex h-11 w-full items-center justify-between rounded-2xl border border-border bg-background px-3 text-left text-base text-foreground outline-none hover:border-primary/60 focus:border-primary"
        >
          <span className="flex items-center gap-2 truncate">
            <MapPin className="h-4 w-4 text-muted-foreground" />
            <span className="truncate">
              {selected
                ? `${selected.label} · ${zoneLabels[selected.zone as Z] ?? selected.zone}`
                : i18n.placeholder}
            </span>
          </span>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </button>
      </DrawerTrigger>
      <DrawerContent className="max-h-[85vh]">
        <DrawerHeader className="shrink-0 border-b border-border/60">
          <DrawerTitle>{i18n.drawerTitle}</DrawerTitle>
          <DrawerDescription>{i18n.drawerDescription}</DrawerDescription>
        </DrawerHeader>

        <div
          data-vaul-no-drag
          className="flex-1 overflow-y-auto overscroll-contain px-4 py-3"
          style={{ touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}
        >
          <button
            type="button"
            data-vaul-no-drag
            onClick={() => selectId("")}
            className={`flex w-full items-center justify-between rounded-xl border px-3 py-3 text-left text-sm ${
              value === ""
                ? "border-primary bg-primary/10 font-semibold text-foreground"
                : "border-border bg-background text-foreground hover:bg-accent"
            }`}
          >
            <span>{i18n.none}</span>
          </button>

          {grouped.map((g) => (
            <div key={g.zone} className="mt-4" data-vaul-no-drag>
              <p className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {zoneLabels[g.zone as Z] ?? g.zone}
              </p>
              <div className="space-y-1.5">
                {g.items.map((loc) => {
                  const active = loc.id === value;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      data-vaul-no-drag
                      onClick={() => selectId(loc.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-3 text-left text-sm ${
                        active
                          ? "border-primary bg-primary/10 font-semibold text-foreground"
                          : "border-border bg-background text-foreground hover:bg-accent"
                      }`}
                    >
                      <span className="truncate">{loc.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="shrink-0 border-t border-border/60 bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {adding ? (
            <div className="space-y-2">
              <input
                autoFocus
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder={i18n.newLabelPlaceholder}
                className="h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground outline-none focus:border-primary"
              />
              <div className="flex gap-2">
                <select
                  value={newZone}
                  onChange={(e) => setNewZone(e.target.value as Z)}
                  className="h-11 flex-1 rounded-xl border border-border bg-background px-2 text-sm text-foreground"
                >
                  {zoneOrder.map((z) => (
                    <option key={z} value={z}>
                      {zoneLabels[z]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setAdding(false);
                    setNewLabel("");
                  }}
                  disabled={busy}
                  className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground"
                >
                  {i18n.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={busy || !newLabel.trim()}
                  className="h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {busy ? "…" : i18n.create}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-background text-sm font-semibold text-foreground hover:border-primary/60 hover:bg-accent"
            >
              <Plus className="h-4 w-4" />
              {i18n.addLocation}
            </button>
          )}
        </div>
      </DrawerContent>
    </DrawerNestedRoot>
  );
}
