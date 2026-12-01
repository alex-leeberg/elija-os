/**
 * HealthLoggingDrawer — Health column "+" button target.
 *
 * Lets the admin log Weight, Height and Head Circumference from one
 * scrollable bottom drawer. Each metric uses the two-wheel
 * `MeasurementWheelDrawer` (whole unit + fraction) so values like
 * 19.750 kg or 82.4 cm can be entered without a keyboard.
 *
 * Bowel movements live in the dedicated `BowelDrawerCard` (writes to
 * `health_observations` with metric_type='bowel_movement').
 */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Scale, Ruler, Baby } from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  TimePickerDrawer,
  nowTimePickerValue,
  combineDayWithTime,
  type TimePickerValue,
} from "@/components/ui/time-picker-drawer";
import { Button } from "@/components/ui/button";
import { MeasurementWheelDrawer } from "@/components/ui/measurement-wheel-drawer";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import {
  getLatestHealthObservationFn,
  upsertHealthObservationFn,
} from "@/server/healthObservations.functions";
import { cmToIn, inToCm, kgToLb, lbToKg } from "@/lib/measurement/wheelMath";


async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("admin-auth-required");
  return token;
}

type MetricKey = "weight" | "height" | "head_circumference";

type WheelConfig = {
  wholeMin: number;
  wholeMax: number;
  wholeUnit: string;
  fractionStep: number;
  fractionMax: number;
  fractionDivisor: number;
  fractionUnit: string;
  fractionPad?: number;
  defaultWhole?: number;
};

type ObsField = {
  key: MetricKey;
  label: string;
  defaultUnit: "kg" | "cm";
  altUnit: "lb" | "in";
  icon: React.ReactNode;
  wheels: Record<string, WheelConfig>;
};

const FIELDS: ObsField[] = [
  {
    key: "weight",
    label: "Weight",
    defaultUnit: "kg",
    altUnit: "lb",
    icon: <Scale className="h-4 w-4" />,
    wheels: {
      kg: {
        wholeMin: 0,
        wholeMax: 100,
        wholeUnit: "kg",
        fractionStep: 10,
        fractionMax: 990,
        fractionDivisor: 1000,
        fractionUnit: "g",
        fractionPad: 3,
        defaultWhole: 15,
      },
      lb: {
        wholeMin: 0,
        wholeMax: 220,
        wholeUnit: "lb",
        fractionStep: 1,
        fractionMax: 9,
        fractionDivisor: 10,
        fractionUnit: ".",
        defaultWhole: 30,
      },
    },
  },
  {
    key: "height",
    label: "Height",
    defaultUnit: "cm",
    altUnit: "in",
    icon: <Ruler className="h-4 w-4" />,
    wheels: {
      cm: {
        wholeMin: 30,
        wholeMax: 220,
        wholeUnit: "cm",
        fractionStep: 1,
        fractionMax: 9,
        fractionDivisor: 10,
        fractionUnit: "mm",
        defaultWhole: 80,
      },
      in: {
        wholeMin: 12,
        wholeMax: 87,
        wholeUnit: "in",
        fractionStep: 1,
        fractionMax: 9,
        fractionDivisor: 10,
        fractionUnit: ".",
        defaultWhole: 32,
      },
    },
  },
  {
    key: "head_circumference",
    label: "Head circumference",
    defaultUnit: "cm",
    altUnit: "in",
    icon: <Baby className="h-4 w-4" />,
    wheels: {
      cm: {
        wholeMin: 25,
        wholeMax: 70,
        wholeUnit: "cm",
        fractionStep: 1,
        fractionMax: 9,
        fractionDivisor: 10,
        fractionUnit: "mm",
        defaultWhole: 45,
      },
      in: {
        wholeMin: 10,
        wholeMax: 28,
        wholeUnit: "in",
        fractionStep: 1,
        fractionMax: 9,
        fractionDivisor: 10,
        fractionUnit: ".",
        defaultWhole: 18,
      },
    },
  },
];

export function HealthLoggingDrawer({
  open,
  dayDate,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  dayDate: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  void dayDate;
  const upsertHealth = useServerFn(upsertHealthObservationFn);
  const getLatestHealth = useServerFn(getLatestHealthObservationFn);
  const qc = useQueryClient();

  const [values, setValues] = useState<Record<string, number | null>>({});
  const [units, setUnits] = useState<Record<string, string>>({});
  const [times, setTimes] = useState<Record<string, TimePickerValue>>({});
  const [saving, setSaving] = useState<string | null>(null);

  // Fetch the most recent value of each metric so the wheel opens pre-seeded
  // on the real-world common case ("yesterday was 18.820 kg → start there").
  const latestQueries = useQueries({
    queries: FIELDS.map((f) => ({
      queryKey: ["last-health-obs", f.key] as const,
      queryFn: async () => {
        const accessToken = await getAccessToken();
        return getLatestHealth({ data: { accessToken, metricKey: f.key } });
      },
      enabled: open,
      staleTime: 60_000,
    })),
  });
  const lastByMetric: Record<
    MetricKey,
    { valueNumeric: number; unit: string | null } | null
  > = {
    weight: null,
    height: null,
    head_circumference: null,
  };
  FIELDS.forEach((f, i) => {
    const latest = latestQueries[i]?.data?.latest ?? null;
    lastByMetric[f.key] = latest
      ? { valueNumeric: latest.valueNumeric, unit: latest.unit }
      : null;
  });

  function reset() {
    setValues({});
    setUnits({});
    setTimes({});
    setSaving(null);
  }


  async function handleSaveObs(field: ObsField) {
    const num = values[field.key];
    if (num == null || !Number.isFinite(num) || num <= 0) return;
    setSaving(field.key);
    try {
      const accessToken = await getAccessToken();
      const t = times[field.key] ?? nowTimePickerValue();
      const observedAt = combineDayWithTime(dayDate ?? null, t);
      await upsertHealth({
        data: {
          accessToken,
          metricKey: field.key,
          valueNumeric: num,
          unit: units[field.key] ?? field.defaultUnit,
          observedAt,
        },
      });
      setValues((v) => ({ ...v, [field.key]: null }));
      // Refresh the historical seed for next open — the value we just saved
      // IS the new last-recorded value.
      qc.invalidateQueries({ queryKey: ["last-health-obs", field.key] });
      onSaved?.();

    } catch (err) {
      console.error("[health-drawer] save failed", err);
    } finally {
      setSaving(null);
    }
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader className="px-4 pb-2 pt-2 sm:px-6">
          <DrawerTitle>Log to Health</DrawerTitle>
          <DrawerDescription>
            Record measurements with precise decimals. Each row saves independently.
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4 sm:px-6">
          {FIELDS.map((field) => {
            const activeUnit = units[field.key] ?? field.defaultUnit;
            const wheelCfg = field.wheels[activeUnit];
            const hasValue = values[field.key] != null;

            // Historical seed: convert the last recorded value into the
            // currently active unit so the wheels open exactly there.
            const last = lastByMetric[field.key];
            let seedValue: number | null = null;
            if (last) {
              const lastUnit = last.unit ?? field.defaultUnit;
              if (lastUnit === activeUnit) {
                seedValue = last.valueNumeric;
              } else if (field.key === "weight") {
                seedValue =
                  activeUnit === "lb"
                    ? kgToLb(last.valueNumeric)
                    : lbToKg(last.valueNumeric);
              } else {
                seedValue =
                  activeUnit === "in"
                    ? cmToIn(last.valueNumeric)
                    : inToCm(last.valueNumeric);
              }
            }

            return (
              <section
                key={field.key}
                className="rounded-2xl border border-border glass-slate p-4 shadow-sm"
              >
                <header className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  <span className="text-muted-foreground">{field.icon}</span>
                  {field.label}
                </header>
                <div className="flex items-center gap-2">
                  <MeasurementWheelDrawer
                    value={values[field.key] ?? null}
                    onChange={(v) =>
                      setValues((m) => ({ ...m, [field.key]: v }))
                    }
                    wholeMin={wheelCfg.wholeMin}
                    wholeMax={wheelCfg.wholeMax}
                    wholeUnit={wheelCfg.wholeUnit}
                    fractionStep={wheelCfg.fractionStep}
                    fractionMax={wheelCfg.fractionMax}
                    fractionDivisor={wheelCfg.fractionDivisor}
                    fractionUnit={wheelCfg.fractionUnit}
                    fractionPad={wheelCfg.fractionPad}
                    defaultWhole={wheelCfg.defaultWhole}
                    seedValue={seedValue}
                    label={field.label}
                    placeholder="—"
                    triggerClassName="h-9 flex-1"
                  />
                  <div className="inline-flex overflow-hidden rounded-md border border-border">
                    {[field.defaultUnit, field.altUnit].map((u) => {

                      const active = activeUnit === u;
                      return (
                        <button
                          key={u}
                          type="button"
                          onClick={() => {
                            setUnits((m) => ({ ...m, [field.key]: u }));
                            // Clear value on unit switch — conversion across
                            // wheel ranges is more confusing than helpful.
                            setValues((m) => ({ ...m, [field.key]: null }));
                          }}
                          className={cn(
                            "px-2.5 py-1 text-sm font-medium transition-colors",
                            active
                              ? "bg-primary text-primary-foreground"
                              : "bg-background text-muted-foreground hover:bg-accent",
                          )}
                        >
                          {u}
                        </button>
                      );
                    })}
                  </div>
                  <TimePickerDrawer
                    value={times[field.key] ?? nowTimePickerValue()}
                    onChange={(v) =>
                      setTimes((m) => ({ ...m, [field.key]: v }))
                    }
                    label={field.label}
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-9"
                    disabled={!hasValue || saving === field.key}
                    onClick={() => void handleSaveObs(field)}
                  >
                    {saving === field.key ? "…" : "Save"}
                  </Button>
                </div>
              </section>
            );
          })}

          {/* Bowel movement intentionally lives in BowelDrawerCard now —
              writes to health_observations(metric_type='bowel_movement'). */}
        </div>

        <DrawerFooter className="px-4 pt-2 sm:px-6">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
