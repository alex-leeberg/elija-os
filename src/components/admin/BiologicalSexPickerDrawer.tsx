/**
 * Phase 3 audit — UI nit: replace native <select> with a Vaul Drawer so
 * the picker rule (mem://design/pickers-use-drawer) holds for the
 * biological-sex control too.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type BiologicalSexValue = "" | "male" | "female";

export function BiologicalSexPickerDrawer({
  value,
  onChange,
  title,
  disabled,
}: {
  value: BiologicalSexValue;
  onChange: (next: BiologicalSexValue) => void;
  title: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const [open, setOpen] = useState(false);

  const options: Array<{ key: BiologicalSexValue; labelKey: string }> = [
    { key: "", labelKey: "settings:child.biologicalSexUnset" },
    { key: "female", labelKey: "settings:child.biologicalSexFemale" },
    { key: "male", labelKey: "settings:child.biologicalSexMale" },
  ];

  const currentLabel =
    value === "male"
      ? t("settings:child.biologicalSexMale")
      : value === "female"
        ? t("settings:child.biologicalSexFemale")
        : t("settings:child.biologicalSexUnset");

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="flex h-11 items-center justify-between rounded-xl border border-border bg-background px-3 text-left text-sm text-foreground outline-none transition-colors focus:border-primary disabled:opacity-50"
        >
          <span className={cn(!value && "text-muted-foreground")}>{currentLabel}</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <div className="flex flex-col gap-2 px-4 pb-2">
          {options.map((opt) => {
            const active = opt.key === value;
            return (
              <button
                key={opt.key || "unset"}
                type="button"
                onClick={() => {
                  onChange(opt.key);
                  setOpen(false);
                }}
                className={cn(
                  "flex h-12 items-center justify-between rounded-2xl border px-4 text-sm transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-muted/40",
                )}
              >
                <span className="font-medium">{t(opt.labelKey)}</span>
                {active ? <span className="text-sm opacity-80">✓</span> : null}
              </button>
            );
          })}
        </div>
        <DrawerFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            {t("common:close", { defaultValue: "Close" })}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
