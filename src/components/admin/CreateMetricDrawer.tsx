/**
 * Custom-metric creator drawer. Vaul-only (per pickers-use-drawer rule).
 * `TextDrawerField` for the label, segmented buttons for category, plain
 * Input for the unit. Confirms via `AsyncButton`.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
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
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { cn } from "@/lib/utils";
import { createCustomMetricFn } from "@/server/customMetrics.functions";
import { SmartInput } from "@/components/ui/smart-input";

type Category = "vital" | "bodily" | "growth" | "custom";
const CATEGORIES: Category[] = ["vital", "bodily", "growth", "custom"];

export function CreateMetricDrawer({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (metricKey: string) => void;
}) {
  const { t } = useTranslation(["history", "common"]);
  const createFn = useServerFn(createCustomMetricFn);

  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<Category>("custom");
  const [unit, setUnit] = useState<string>("");

  function reset() {
    setLabel("");
    setCategory("custom");
    setUnit("");
  }

  async function handleSave() {
    const trimmed = label.trim();
    if (!trimmed) {
      toast.error(t("history:customMetric.errorMissingName"));
      return;
    }
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new Error("admin-auth-required");

    const result = await createFn({
      data: {
        accessToken,
        label: trimmed,
        category,
        unit: unit.trim() ? unit.trim() : null,
        iconName: null,
      },
    });

    if (!result.ok) throw new Error(result.error);
    toast.success(t("history:customMetric.success", { label: trimmed }));
    reset();
    onOpenChange(false);
    onCreated?.(result.metric.key);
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
            <DrawerTitle>{t("history:customMetric.title")}</DrawerTitle>
            <DrawerDescription>{t("history:customMetric.description")}</DrawerDescription>
          </DrawerHeader>

          <div className="flex flex-col gap-4 px-4 pb-2">
            <div className="flex flex-col gap-2">
              <Label className="text-sm font-semibold text-muted-foreground">
                {t("history:customMetric.nameLabel")}
              </Label>
              <TextDrawerField
                value={label}
                onChange={setLabel}
                singleLine
                maxLength={60}
                placeholder={t("history:customMetric.namePlaceholder")}
                title={t("history:customMetric.nameLabel")}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label className="text-sm font-semibold text-muted-foreground">
                {t("history:customMetric.categoryLabel")}
              </Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                      category === c
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-card hover:bg-muted/60",
                    )}
                  >
                    {t(`history:customMetric.category.${c}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label
                htmlFor="custom-metric-unit"
                className="text-sm font-semibold text-muted-foreground"
              >
                {t("history:customMetric.unitLabel")}
              </Label>
              <SmartInput
                id="custom-metric-unit"
                value={unit}
                onChange={setUnit}
                placeholder={t("history:customMetric.unitPlaceholder")}
                title={t("history:customMetric.unitLabel")}
                maxLength={20}
              />
            </div>
          </div>

          <DrawerFooter className="px-4 pt-2">
            <AsyncButton
              onClick={handleSave}
              errorToast={(err) =>
                t("history:customMetric.errorGeneric", {
                  message: err instanceof Error ? err.message : String(err),
                })
              }
            >
              {t("history:customMetric.save")}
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
