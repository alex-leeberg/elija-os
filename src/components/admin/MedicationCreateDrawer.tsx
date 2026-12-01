import { useState } from "react";
import { useTranslation } from "react-i18next";

import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { IconPickerDrawer } from "@/components/admin/IconPickerDrawer";
import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { createFamilyMedicationTypeFn } from "@/server/medicationTypes.functions";
import { SmartInput } from "@/components/ui/smart-input";

/**
 * Phase 4 — Create a new per-family medication type. Stored in
 * `health_metric_types` with category='medication'. See
 * `src/server/medicationTypes.server.ts`.
 */
export function MedicationCreateDrawer({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
}) {
  const { t } = useTranslation(["history", "common"]);
  const createFn = useServerFn(createFamilyMedicationTypeFn);

  const [label, setLabel] = useState("");
  const [unit, setUnit] = useState<string>("mg");
  const [dose, setDose] = useState<number | null>(null);
  const [iconName, setIconName] = useState<string>("pill");

  function reset() {
    setLabel("");
    setUnit("mg");
    setDose(null);
    setIconName("pill");
  }

  async function handleSave() {
    const trimmed = label.trim();
    if (trimmed.length === 0) {
      toast.error(t("history:medication.create.errorMissingName"));
      return;
    }
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new Error("admin-auth-required");

    const result = await createFn({
      data: {
        accessToken,
        label: trimmed,
        unit: unit.trim() ? unit.trim() : null,
        iconName: iconName || null,
        defaultDoseText:
          dose != null && Number.isFinite(dose)
            ? `${dose}${unit.trim() ? ` ${unit.trim()}` : ""}`
            : null,
      },
    });

    if (!result.ok) {
      throw new Error(result.error);
    }
    toast.success(t("history:medication.create.success", { label: trimmed }));
    reset();
    onOpenChange(false);
    onCreated?.();
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DrawerContent className="max-h-[88vh]">
        <div className="mx-auto w-full max-w-xl">
          <DrawerHeader className="text-left">
            <DrawerTitle>{t("history:medication.create.title")}</DrawerTitle>
            <DrawerDescription>
              {t("history:medication.create.description")}
            </DrawerDescription>
          </DrawerHeader>

          <div className="flex flex-col gap-4 px-4 pb-2">
            <div className="flex items-end gap-3">
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-semibold text-muted-foreground">
                  {t("history:medication.create.iconLabel")}
                </Label>
                <IconPickerDrawer
                  value={iconName}
                  onChange={setIconName}
                  title={t("history:medication.create.iconLabel")}
                />
              </div>
              <div className="flex flex-1 flex-col gap-2">
                <Label
                  htmlFor="med-name"
                  className="text-sm font-semibold text-muted-foreground"
                >
                  {t("history:medication.create.nameLabel")}
                </Label>
                <SmartInput
                  id="med-name"
                  value={label}
                  onChange={setLabel}
                  placeholder={t("history:medication.create.namePlaceholder")}
                  maxLength={80}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-semibold text-muted-foreground">
                  {t("history:medication.create.doseLabel")}
                </Label>
                <NumberDrawerField
                  variant="integer"
                  value={dose}
                  onChange={(v) => setDose(typeof v === "number" ? v : null)}
                  min={0}
                  max={5000}
                  step={5}
                  unit={unit}
                  placeholder={t("history:medication.create.dosePlaceholder")}
                  clearable
                  title={t("history:medication.create.doseLabel")}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label
                  htmlFor="med-unit"
                  className="text-sm font-semibold text-muted-foreground"
                >
                  {t("history:medication.create.unitLabel")}
                </Label>
                <SmartInput
                  id="med-unit"
                  value={unit}
                  onChange={setUnit}
                  placeholder="mg / ml / IU"
                  maxLength={20}
                />
              </div>
            </div>
          </div>

          <DrawerFooter className="px-4 pt-2">
            <AsyncButton
              onClick={handleSave}
              successToast={undefined}
              errorToast={(err) =>
                t("history:medication.create.errorGeneric", {
                  message: err instanceof Error ? err.message : String(err),
                })
              }
            >
              {t("history:medication.create.save")}
            </AsyncButton>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t("common:cancel", { defaultValue: "Cancel" })}
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
