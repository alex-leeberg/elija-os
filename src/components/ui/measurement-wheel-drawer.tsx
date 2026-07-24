import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw, Ruler } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Wheel, wheelRange } from "@/components/ui/wheel";
import { cn } from "@/lib/utils";
import {
  composeMeasurement,
  decomposeMeasurement,
} from "@/lib/measurement/wheelMath";

/**
 * Two-wheel measurement picker (whole + fraction) inside a Vaul drawer.
 * Used for weight (kg+g), height (cm+mm), head circumference (cm+mm), and
 * the imperial counterparts (tenths). Reuses the shared Wheel primitive —
 * no forked drawer chrome.
 *
 * Stored value is always a single decimal in `wholeUnit` units:
 *   - weight kg: 19.75 means 19 kg 750 g
 *   - height cm: 82.4 means 82 cm 4 mm
 */
export type MeasurementWheelDrawerProps = {
  value: number | null | undefined;
  onChange: (next: number | null) => void;
  wholeMin: number;
  wholeMax: number;
  wholeUnit: string; // "kg" | "lb" | "cm" | "in"
  fractionStep: number; // step BETWEEN displayed fraction values (e.g. 10 grams)
  fractionMax: number; // highest displayed fraction (e.g. 990 grams)
  fractionDivisor: number; // units per whole unit (1000 for g→kg, 10 for mm→cm)
  fractionUnit: string; // "g" | "mm"
  /** Padding for whole display, e.g. 2 for cm so "82" stays aligned. */
  wholePad?: number;
  /** Padding for fraction display, e.g. 3 for grams ("050"). */
  fractionPad?: number;
  /** Drawer label / trigger prefix. */
  label?: string;
  title?: string;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  triggerClassName?: string;
  /** Optional default when value is null (whole units). */
  defaultWhole?: number;
  /**
   * Historical seed — last recorded value of THIS metric for THIS child,
   * in `wholeUnit` units. Used to pre-fill the wheels when `value` is null
   * so the user doesn't have to scroll on the common case of a small daily
   * delta (e.g. yesterday was 18.820 kg → open on 18 / 820).
   */
  seedValue?: number | null;
};


function pad(n: number, len: number): string {
  return String(n).padStart(len, "0");
}

function formatValue(
  value: number | null | undefined,
  unit: string,
  fractionDivisor: number,
): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const digits = Math.max(0, Math.round(Math.log10(fractionDivisor)));
  return `${value.toFixed(digits).replace(/\.?0+$/, "")} ${unit}`;
}

export function MeasurementWheelDrawer(props: MeasurementWheelDrawerProps) {
  const {
    value,
    onChange,
    wholeMin,
    wholeMax,
    wholeUnit,
    fractionStep,
    fractionMax,
    fractionDivisor,
    fractionUnit,
    wholePad = 0,
    fractionPad = 0,
    label,
    title,
    placeholder,
    clearable = true,
    disabled,
    triggerClassName,
    defaultWhole,
    seedValue,
  } = props;

  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const [whole, setWhole] = useState<number>(wholeMin);
  const [fraction, setFraction] = useState<number>(0);

  useEffect(() => {
    if (!open) return;
    // Seed precedence: in-progress draft (`value`) → historical last value
    // (`seedValue`) → caller-provided `defaultWhole` → midpoint fallback
    // (handled inside decomposeMeasurement).
    const seed = value ?? seedValue ?? null;
    const d = decomposeMeasurement(seed, {
      fractionDivisor,
      fractionStep,
      fractionMax,
      wholeMin,
      wholeMax,
      defaultWhole,
    });
    setWhole(d.whole);
    setFraction(d.fraction);
  }, [open, value, seedValue, fractionDivisor, fractionStep, fractionMax, wholeMin, wholeMax, defaultWhole]);


  const wholeOptions = wheelRange(wholeMin, wholeMax, 1);
  const fractionOptions = wheelRange(0, fractionMax, fractionStep);

  function handleDone() {
    onChange(composeMeasurement(whole, fraction, fractionDivisor));
    setOpen(false);
  }

  function handleClear() {
    onChange(null);
    setOpen(false);
  }

  const triggerText = formatValue(value, wholeUnit, fractionDivisor);
  const isEmpty = value == null;

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          "h-9 justify-start gap-2 font-normal",
          isEmpty && "text-muted-foreground",
          triggerClassName,
        )}
      >
        <Ruler className="h-4 w-4 shrink-0" aria-hidden />
        {label ? <span className="text-muted-foreground">{label}:</span> : null}
        {isEmpty && placeholder ? (
          <span>{placeholder}</span>
        ) : (
          <span>{triggerText}</span>
        )}
      </Button>

      <DrawerContent className="max-h-[80vh]">
        <DrawerHeader>
          <DrawerTitle>{title ?? label ?? t("inputs.pickValue")}</DrawerTitle>
        </DrawerHeader>

        <div className="flex items-center justify-center gap-3 py-4">
          <Wheel
            ariaLabel={`${wholeUnit}`}
            options={wholeOptions}
            value={whole}
            onChange={setWhole}
            format={wholePad > 0 ? (n) => pad(n, wholePad) : undefined}
          />
          <span className="text-sm text-muted-foreground">{wholeUnit}</span>

          <Wheel
            ariaLabel={`${fractionUnit}`}
            options={fractionOptions}
            value={fraction}
            onChange={setFraction}
            format={fractionPad > 0 ? (n) => pad(n, fractionPad) : undefined}
            width="w-24"
            loop
          />
          <span className="text-sm text-muted-foreground">{fractionUnit}</span>

        </div>

        <DrawerFooter className="flex-row gap-2">
          {clearable ? (
            <Button type="button" variant="ghost" onClick={handleClear} className="flex-1">
              <RotateCcw className="mr-2 h-4 w-4" />
              {t("clear")}
            </Button>
          ) : null}
          <Button type="button" onClick={handleDone} className="flex-1">
            {t("done")}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
