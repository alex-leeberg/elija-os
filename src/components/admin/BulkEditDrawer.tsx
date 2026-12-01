/**
 * Phase 5 — Bulk Edit drawer.
 *
 * The metric grid is now dynamic: it consumes the same
 * `listFilterableMetricsFn` query as `TimelineTagBar`, so any custom metric
 * the PO creates shows up as a tile here automatically. `bowel_movement`
 * is still rendered with a segmented text picker; everything else uses
 * `NumberDrawerField`. Numeric bounds come from the Tier A/B registry when
 * known, otherwise sensible defaults derived from the DB unit.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronRight, Plus } from "lucide-react";

import { CreateMetricDrawer } from "@/components/admin/CreateMetricDrawer";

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
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import {
  TimePickerDrawer,
  nowTimePickerValue,
  type TimePickerValue,
} from "@/components/ui/time-picker-drawer";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { bulkLogHealthObservationsFn } from "@/server/bulkLogObservations.functions";
import { listFilterableMetricsFn } from "@/server/customMetrics.functions";
import {
  BIOMETRIC_METRIC_KEYS,
  disabledMetricsForSelection,
  validateBulkSelection,
} from "@/lib/timeline/bulkObservations";

const METRICS_QUERY_KEY = ["filterable-metrics"] as const;

type BulkMetric = {
  key: string;
  label: string;
  /** "numeric" | "bowel" */
  kind: "numeric" | "bowel";
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
};

/** Numeric bounds for the well-known built-ins. Anything not listed falls
 *  back to generic 0..999 (step 1) so the wheel is still usable. */
const NUMERIC_DEFAULTS: Record<
  string,
  { min: number; max: number; step: number; unit?: string }
> = {
  mood: { min: 1, max: 10, step: 1 },
  sleep: { min: 0, max: 12, step: 1, unit: "h" },
  weight: { min: 0, max: 200, step: 1, unit: "kg" },
  height: { min: 0, max: 220, step: 1, unit: "cm" },
  head_circumference: { min: 20, max: 70, step: 1, unit: "cm" },
  heart_rate: { min: 30, max: 220, step: 1, unit: "bpm" },
  sleep_score: { min: 0, max: 100, step: 1 },
  spo2: { min: 50, max: 100, step: 1, unit: "%" },
  respiratory_rate: { min: 5, max: 60, step: 1, unit: "rpm" },
  glucose: { min: 30, max: 400, step: 1, unit: "mg/dL" },
  hrv: { min: 0, max: 250, step: 1, unit: "ms" },
};

const BOWEL_OPTIONS: Array<{ value: "soft" | "normal" | "hard" }> = [
  { value: "soft" },
  { value: "normal" },
  { value: "hard" },
];

export function BulkEditDrawer({
  open,
  onOpenChange,
  selectedDates,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedDates: string[];
  onSaved?: () => void;
}) {
  const { t } = useTranslation(["history", "common"]);
  const bulkFn = useServerFn(bulkLogHealthObservationsFn);
  const listFn = useServerFn(listFilterableMetricsFn);
  const queryClient = useQueryClient();

  const metricsQuery = useQuery({
    queryKey: METRICS_QUERY_KEY,
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) return { ok: true as const, metrics: [] };
      return listFn({ data: { accessToken } });
    },
    staleTime: 60_000,
  });

  const metricsList = useMemo<BulkMetric[]>(() => {
    const labelFor = (key: string, fallback: string): string => {
      // i18n labels exist for the legacy 5 (mood, sleep, weight, height, bowel)
      const builtinKey =
        key === "bowel_movement"
          ? "bowel"
          : key === "mood" || key === "sleep" || key === "weight" || key === "height"
            ? key
            : null;
      if (builtinKey) {
        return t(`history:bulk.metrics.${builtinKey}`, { defaultValue: fallback });
      }
      return fallback;
    };

    const out: BulkMetric[] = [
      {
        key: "mood",
        label: labelFor("mood", "Mood"),
        kind: "numeric",
        ...NUMERIC_DEFAULTS.mood,
      },
      {
        key: "sleep",
        label: labelFor("sleep", "Sleep"),
        kind: "numeric",
        ...NUMERIC_DEFAULTS.sleep,
      },
    ];

    const seen = new Set(out.map((m) => m.key));
    for (const m of metricsQuery.data?.metrics ?? []) {
      if (seen.has(m.key)) continue;
      seen.add(m.key);
      const defaults = NUMERIC_DEFAULTS[m.key];
      if (m.key === "bowel_movement") {
        out.push({ key: m.key, label: labelFor(m.key, m.label), kind: "bowel" });
      } else {
        out.push({
          key: m.key,
          label: labelFor(m.key, m.label),
          kind: "numeric",
          unit: defaults?.unit ?? m.unit ?? undefined,
          min: defaults?.min ?? 0,
          max: defaults?.max ?? 999,
          step: defaults?.step ?? 1,
        });
      }
    }
    return out;
  }, [metricsQuery.data, t]);

  const [metric, setMetric] = useState<BulkMetric | null>(null);
  const [numericValue, setNumericValue] = useState<number | null>(null);
  const [bowelValue, setBowelValue] = useState<"soft" | "normal" | "hard" | null>(null);
  const [observedAt, setObservedAt] = useState<TimePickerValue>(() => nowTimePickerValue());
  const [createOpen, setCreateOpen] = useState(false);

  const disabledMetrics = useMemo(
    () => disabledMetricsForSelection(selectedDates),
    [selectedDates],
  );

  // If the selected metric disappears from the registry (e.g. after a refetch
  // races with a soft-delete), clear it so the UI doesn't pin a stale row.
  useEffect(() => {
    if (metric && !metricsList.some((m) => m.key === metric.key)) {
      setMetric(null);
      setNumericValue(null);
      setBowelValue(null);
    }
  }, [metric, metricsList]);

  function reset() {
    setMetric(null);
    setNumericValue(null);
    setBowelValue(null);
  }

  async function handleConfirm() {
    if (!metric) throw new Error("metric-required");

    const validation = validateBulkSelection({
      dates: selectedDates,
      metricKey: metric.key,
    });
    if (validation) throw new Error(validation.kind);

    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new Error("admin-auth-required");

    const result = await bulkFn({
      data: {
        accessToken,
        metricKey: metric.key,
        dates: selectedDates,
        valueNumeric: metric.kind === "numeric" ? numericValue : null,
        valueText: metric.kind === "bowel" ? bowelValue : null,
        unit: metric.unit ?? null,
        observedAtHour: observedAt.hour,
        observedAtMinute: observedAt.minute,
      },
    });
    if (!result.ok) throw new Error(result.error);

    toast.success(
      t("history:bulk.successToast", {
        defaultValue: "{{count}} days updated",
        count: result.affectedDays,
      }),
    );
    reset();
    onOpenChange(false);
    onSaved?.();
  }

  const canConfirm =
    !!metric &&
    ((metric.kind === "numeric" && numericValue != null) ||
      (metric.kind === "bowel" && bowelValue != null));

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
            <DrawerTitle>
              {t("history:bulk.title", {
                defaultValue: "Edit {{count}} days",
                count: selectedDates.length,
              })}
            </DrawerTitle>
            <DrawerDescription>
              {t("history:bulk.description", {
                defaultValue:
                  "Apply the same value to every selected day. Biometrics are disabled when a future day is selected.",
              })}
            </DrawerDescription>
          </DrawerHeader>

          <div className="flex flex-col gap-4 px-4 pb-2">
            <div className="flex flex-col gap-2">
              <Label className="text-sm font-semibold text-muted-foreground">
                {t("history:bulk.metricLabel", { defaultValue: "Metric" })}
              </Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {metricsList.map((m) => {
                  const disabled =
                    BIOMETRIC_METRIC_KEYS.has(m.key) && disabledMetrics.has(m.key);
                  const active = metric?.key === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setMetric(m);
                        setNumericValue(null);
                        setBowelValue(null);
                      }}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                        active
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-card text-foreground hover:bg-muted/60",
                        disabled && "cursor-not-allowed opacity-40 hover:bg-card",
                      )}
                      title={
                        disabled
                          ? t("history:bulk.disabledFutureHint", {
                              defaultValue:
                                "Biometrics can't be logged on future days.",
                            })
                          : undefined
                      }
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate">{m.label}</span>
                        {active && <ChevronRight className="h-4 w-4 shrink-0" />}
                      </div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className={cn(
                    "rounded-lg border border-dashed border-border glass-slate px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:glass-slate hover:text-foreground",
                  )}
                  aria-label={t("history:customMetric.addTooltip", {
                    defaultValue: "Add a custom tracker",
                  })}
                >
                  <div className="flex items-center justify-center gap-1">
                    <Plus className="h-4 w-4" aria-hidden />
                    <span>
                      {t("history:customMetric.addChip", { defaultValue: "New" })}
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {metric?.kind === "numeric" && (
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-semibold text-muted-foreground">
                  {t("history:bulk.valueLabel", { defaultValue: "Value" })}
                </Label>
                <NumberDrawerField
                  variant="integer"
                  value={numericValue}
                  onChange={(v) => setNumericValue(typeof v === "number" ? v : null)}
                  min={metric.min ?? 0}
                  max={metric.max ?? 100}
                  step={metric.step ?? 1}
                  unit={metric.unit}
                  clearable
                  title={metric.label}
                />
              </div>
            )}

            {metric?.kind === "bowel" && (
              <div className="flex flex-col gap-2">
                <Label className="text-sm font-semibold text-muted-foreground">
                  {t("history:bulk.valueLabel", { defaultValue: "Value" })}
                </Label>
                <div className="flex gap-2">
                  {BOWEL_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => setBowelValue(o.value)}
                      className={cn(
                        "flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                        bowelValue === o.value
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-card hover:bg-muted/60",
                      )}
                    >
                      {t(`history:bulk.bowel.${o.value}`)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {metric && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border glass-slate px-3 py-2">
                <Label className="text-sm font-semibold text-muted-foreground">
                  {t("history:bulk.timeLabel", { defaultValue: "Time of day" })}
                </Label>
                <TimePickerDrawer
                  value={observedAt}
                  onChange={setObservedAt}
                  label={t("history:bulk.timeLabel", { defaultValue: "Time of day" })}
                />
              </div>
            )}
          </div>

          <DrawerFooter className="px-4 pt-2">
            <AsyncButton
              onClick={handleConfirm}
              disabled={!canConfirm}
              errorToast={(err) =>
                t("history:bulk.errorGeneric", {
                  defaultValue: "Failed: {{message}}",
                  message: err instanceof Error ? err.message : String(err),
                })
              }
            >
              {t("history:bulk.confirm", {
                defaultValue: "Apply to {{count}} days",
                count: selectedDates.length,
              })}
            </AsyncButton>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t("common:cancel", { defaultValue: "Cancel" })}
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
      <CreateMetricDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(key) => {
          void queryClient.invalidateQueries({ queryKey: METRICS_QUERY_KEY });
          // Pre-select the newly created metric so the PO can log immediately.
          const defaults = NUMERIC_DEFAULTS[key];
          setMetric({
            key,
            label: key,
            kind: key === "bowel_movement" ? "bowel" : "numeric",
            unit: defaults?.unit,
            min: defaults?.min ?? 0,
            max: defaults?.max ?? 999,
            step: defaults?.step ?? 1,
          });
        }}
      />
    </Drawer>
  );
}
