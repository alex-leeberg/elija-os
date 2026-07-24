import { Check } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

export type RegionOption = {
  code: string; // ISO 3166-2 (e.g. "DE-BY")
  label: string;
};

/**
 * Bundled list of the 16 German Bundesländer. The default lookup uses the
 * German short names so the picker reads naturally for our DE-first users
 * even when the app is set to English (the codes are international).
 */
export const GERMAN_REGIONS: ReadonlyArray<RegionOption> = [
  { code: "DE-BW", label: "Baden-Württemberg" },
  { code: "DE-BY", label: "Bayern" },
  { code: "DE-BE", label: "Berlin" },
  { code: "DE-BB", label: "Brandenburg" },
  { code: "DE-HB", label: "Bremen" },
  { code: "DE-HH", label: "Hamburg" },
  { code: "DE-HE", label: "Hessen" },
  { code: "DE-MV", label: "Mecklenburg-Vorpommern" },
  { code: "DE-NI", label: "Niedersachsen" },
  { code: "DE-NW", label: "Nordrhein-Westfalen" },
  { code: "DE-RP", label: "Rheinland-Pfalz" },
  { code: "DE-SL", label: "Saarland" },
  { code: "DE-SN", label: "Sachsen" },
  { code: "DE-ST", label: "Sachsen-Anhalt" },
  { code: "DE-SH", label: "Schleswig-Holstein" },
  { code: "DE-TH", label: "Thüringen" },
];

export type RegionPickerDrawerProps = {
  value: string;
  onChange: (code: string) => void;
  title?: string;
  options?: ReadonlyArray<RegionOption>;
  triggerClassName?: string;
  disabled?: boolean;
};

/**
 * Vaul drawer for picking the regional holiday calendar (per
 * `mem://pickers-use-drawer`: never a popover). The active region is rendered
 * with a checkmark; the rest are tappable rows.
 */
export function RegionPickerDrawer({
  value,
  onChange,
  title = "Region",
  options = GERMAN_REGIONS,
  triggerClassName,
  disabled,
}: RegionPickerDrawerProps) {
  const [open, setOpen] = useState(false);
  const activeLabel = useMemo(
    () => options.find((o) => o.code === value)?.label ?? value,
    [options, value],
  );

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            "w-full justify-between gap-2 rounded-xl border-border bg-background text-sm font-medium",
            triggerClassName,
          )}
        >
          <span className="truncate">{activeLabel}</span>
          <span className="text-xs text-muted-foreground">{value}</span>
        </Button>
      </DrawerTrigger>
      <DrawerContent className="max-h-[85vh]">
        <DrawerHeader className="shrink-0 text-left">
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <ul
          data-vaul-no-drag
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          style={{ touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}
        >
          {options.map((opt) => {
            const active = opt.code === value;
            return (
              <li key={opt.code} data-vaul-no-drag>
                <button
                  type="button"
                  data-vaul-no-drag
                  onClick={() => {
                    onChange(opt.code);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left text-sm transition-colors",
                    active
                      ? "bg-primary/10 text-foreground"
                      : "text-foreground hover:bg-accent",
                  )}
                >
                  <span className="flex flex-col">
                    <span className="font-medium">{opt.label}</span>
                    <span className="text-xs text-muted-foreground">{opt.code}</span>
                  </span>
                  {active ? (
                    <Check className="h-5 w-5 text-primary" aria-hidden />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </DrawerContent>
    </Drawer>
  );
}
