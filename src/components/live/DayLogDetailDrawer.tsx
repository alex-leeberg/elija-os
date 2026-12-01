/** A readable, PATCH-only correction drawer for one day-record entry. */
import { useEffect, useState } from "react";
import { Apple, FileText, HeartPulse, Moon, Pill, Scale, StickyNote, Stethoscope, Toilet, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";

import { bowelKeyToStep, bowelStepToKey } from "@elija-os/core/autolog/bowel";
import { ratingToSleepScale, SLEEP_SCALE_STEPS } from "@elija-os/core/autolog/sleepToEnergy";
import type { DayLogChip, DayLogKind } from "@elija-os/core/dayFeed/logChip";
import { convertFoodQuantity, DRINK_UNITS, FOOD_UNITS, foodQuantityMax, foodQuantityStep, formatFraction, FRACTION_STEPS, FRACTION_UNITS, isKilogramUnit, legacyAmountToUnit, packToGrams, normalizeFoodQuantityUnit, STORED_FOOD_UNIT, type FoodQuantityUnit } from "@elija-os/core/dayFeed/foodQuantity";
import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { dayLogValueLabel } from "@/components/live/DayLogChips";
import { requestDayLogReload } from "@/lib/dayLog/dayLogBus";
import { cn } from "@/lib/utils";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { removeDayLogEntryFn, updateDayLogEntryFn } from "@/server/autolog.functions";

type EditableSource = "nutrition_log_entries" | "health_observations" | "daily_metric_entries" | "daily_logbook_entries";
type Field = "amount" | "weight" | "sleep" | "bowel" | "number" | "text" | null;

const ICONS: Record<DayLogKind, typeof Apple> = { food: Apple, weight: Scale, medication: Pill, sleep: Moon, bowel: Toilet, note: StickyNote, document: FileText, health: Stethoscope };
type StoredUnit = "Stück" | "Packung" | "g" | "Glas" | "ml";

function editableSource(chip: DayLogChip): EditableSource | null {
  return chip.source === "documents_registry" ? null : chip.source as EditableSource;
}
function fieldFor(chip: DayLogChip): Field {
  if (chip.source === "documents_registry") return null;
  if (chip.kind === "food") return "amount";
  if (chip.kind === "weight") return "weight";
  if (chip.kind === "sleep") return "sleep";
  if (chip.kind === "bowel") return "bowel";
  // "Sonstiges" (other health values): measured numbers edit as a number, anything else as text.
  if (chip.kind === "health") return chip.valueNumeric != null && !chip.value?.match(/[a-zA-ZäöüÄÖÜ]{2,}/) ? "number" : "text";
  return chip.kind === "medication" || chip.kind === "note" ? "text" : null;
}
function parseNumber(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = value.replace(",", ".").match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

/* Dark-drawer controls: readable glass on navy, bright when selected. */
const INK_FIELD =
  "h-12 w-full justify-start rounded-2xl border-white/20 bg-white/10 px-4 text-base text-white shadow-none hover:bg-white/15 hover:text-white [&_span]:text-white [&_svg]:text-white/70";
const SEGMENT = "min-h-11 flex-1 rounded-full px-3 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300";
const SEGMENT_ON = "bg-white text-slate-900 shadow-sm";
const SEGMENT_OFF = "text-white hover:bg-white/10";

export function DayLogDetailDrawer({ chip, onOpenChange, onChanged, readOnly = false }: {
  chip: DayLogChip | null;
  onOpenChange: (open: boolean) => void;
  onChanged?: () => void;
  readOnly?: boolean;
}) {
  const { t, i18n } = useTranslation(["live", "common"]);
  const update = useServerFn(updateDayLogEntryFn);
  const remove = useServerFn(removeDayLogEntryFn);
  const field = chip ? fieldFor(chip) : null;
  const source = chip ? editableSource(chip) : null;
  const [kg, setKg] = useState<number | null>(null);
  const [grams, setGrams] = useState<number | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [unit, setUnit] = useState<FoodQuantityUnit>("piece");
  const [legacyUnit, setLegacyUnit] = useState<string | null>(null);
  const [unitChanged, setUnitChanged] = useState(false);
  const [gramsPerPack, setGramsPerPack] = useState<number | null>(null);
  const [mlPerGlass, setMlPerGlass] = useState<number | null>(null);
  const [sizeChanged, setSizeChanged] = useState(false);
  const [sleep, setSleep] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [bowel, setBowel] = useState<1 | 2 | 3 | null>(null);
  const [numberValue, setNumberValue] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!chip) return;
    setConfirmDelete(false);
    const numeric = chip.valueNumeric ?? parseNumber(chip.value ?? null);
    if (fieldFor(chip) === "weight") {
      setKg(numeric != null ? Math.floor(numeric) : null);
      setGrams(numeric != null ? Math.round((numeric - Math.floor(numeric)) * 1000) : null);
    } else { setKg(null); setGrams(null); }
    setAmount(fieldFor(chip) === "amount" ? legacyAmountToUnit(numeric, chip.unit) : null);
    const normalizedUnit = normalizeFoodQuantityUnit(chip.unit, chip.isDrink);
    const lowerUnit = chip.unit?.toLocaleLowerCase() ?? null;
    const knownUnits = ["stück", "piece", "g", "gram", "gramm", "kg", "kilogram", "kilogramm", "packung", "pack", "glas", "glass", "becher", "ml", "l", "liter"];
    setUnit(normalizedUnit);
    setLegacyUnit(lowerUnit && !knownUnits.includes(lowerUnit) ? chip.unit ?? null : null);
    // Old kilogram entries are stored again as grams when saved.
    setUnitChanged(isKilogramUnit(chip.unit));
    setGramsPerPack(chip.gramsPerPack ?? null);
    setMlPerGlass(chip.mlPerServing ?? null);
    setSizeChanged(false);
    setSleep(fieldFor(chip) === "sleep" ? (numeric != null && numeric <= SLEEP_SCALE_STEPS ? numeric : ratingToSleepScale(numeric ?? 0) ?? null) : null);
    setText(fieldFor(chip) === "text" ? chip.value ?? chip.label ?? "" : "");
    setBowel(fieldFor(chip) === "bowel" ? bowelKeyToStep(chip.value ?? null) ?? (numeric === 1 || numeric === 2 || numeric === 3 ? numeric : null) : null);
    setNumberValue(fieldFor(chip) === "number" ? numeric : null);
  }, [chip]);

  const time = chip ? new Date(chip.createdAt).toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" }) : "";
  const save = async () => {
    if (!chip || !source) return;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    const payload: { accessToken: string; source: EditableSource; entryId: string; valueNumeric?: number | null; valueText?: string | null; unit?: StoredUnit; rememberUnit?: boolean; servingSize?: { gramsPerPack?: number | null; mlPerServing?: number | null } } = { accessToken, source, entryId: chip.id };
    if (field === "amount") {
      payload.valueNumeric = amount;
      if (unitChanged) payload.unit = STORED_FOOD_UNIT[unit] as StoredUnit;
      payload.rememberUnit = unitChanged;
      if (sizeChanged) payload.servingSize = chip.isDrink ? { mlPerServing: mlPerGlass } : { gramsPerPack };
    }
    if (field === "weight") payload.valueNumeric = kg == null && grams == null ? null : Number(((kg ?? 0) + (grams ?? 0) / 1000).toFixed(3));
    if (field === "sleep") payload.valueNumeric = sleep;
    if (field === "text") payload.valueText = text.trim() || null;
    if (field === "bowel") {
      if (bowel == null) return;
      payload.valueText = bowelStepToKey(bowel);
      payload.valueNumeric = bowel;
    }
    if (field === "number") payload.valueNumeric = numberValue;
    await update({ data: payload });
    requestDayLogReload(); onChanged?.(); onOpenChange(false);
  };
  const destroy = async () => {
    if (!chip || !source) return;
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    await remove({ data: { accessToken, source, entryId: chip.id } });
    requestDayLogReload(); onChanged?.(); onOpenChange(false);
  };
  const changeUnit = (next: FoodQuantityUnit) => {
    setAmount((current) => legacyUnit ? current : convertFoodQuantity(current, unit, next) ?? (FRACTION_UNITS.includes(next) ? 1 : null));
    setUnit(next);
    setLegacyUnit(null);
    setUnitChanged(true);
  };
  const Icon = chip ? ICONS[chip.kind] : HeartPulse;

  return (
    <Drawer open={Boolean(chip)} onOpenChange={onOpenChange}>
      <DrawerContent surface="ink" className="max-h-[92vh] md:mx-auto md:max-w-3xl">
        {chip ? <>
          <div className="relative min-h-48 overflow-hidden bg-sky-100">
            {chip.imageUrl ? <img src={chip.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <Icon className="absolute inset-0 m-auto h-20 w-20 text-sky-800" aria-hidden />}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/15 to-transparent" />
            <DrawerHeader className="absolute inset-x-0 bottom-0 text-left">
              <DrawerTitle className="text-2xl text-white">{chip.kind === "bowel" ? t("live:autolog.chip.bowel") : chip.label}</DrawerTitle>
              <DrawerDescription className="text-base text-white/85">{chip.kind === "bowel" && dayLogValueLabel(chip, t) ? `${dayLogValueLabel(chip, t)} · ` : ""}{time} · {chip.fromChild ? t("live:dayLog.detail.fromChild") : t("live:dayLog.detail.fromParent")}</DrawerDescription>
            </DrawerHeader>
          </div>
          <div className="space-y-4 overflow-y-auto px-4 py-4 text-foreground sm:px-6">
            {!readOnly && field === "amount" ? <>
              <div>
                <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/75">{t("live:dayLog.detail.unit")}</p>
                {legacyUnit ? <p className="mb-2 text-base font-semibold text-white">{legacyUnit}</p> : null}
                <div role="group" aria-label={t("live:dayLog.detail.unit")} className="flex gap-1 rounded-full bg-white/10 p-1 ring-1 ring-white/15">
                  {(chip.isDrink ? DRINK_UNITS : FOOD_UNITS).map((choice) => <button key={choice} type="button" aria-pressed={unit === choice} onClick={() => changeUnit(choice)} className={cn(SEGMENT, unit === choice ? SEGMENT_ON : SEGMENT_OFF)}>{t(`live:dayLog.detail.units.${choice}`)}</button>)}
                </div>
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/75">{t("live:dayLog.detail.amount")}</p>
                {FRACTION_UNITS.includes(unit) && !legacyUnit ? (
                  <div role="group" aria-label={t("live:dayLog.detail.amount")} className="grid grid-cols-4 gap-2">
                    {FRACTION_STEPS.map((step) => (
                      <button key={step} type="button" aria-pressed={amount === step} onClick={() => setAmount(step)} className={cn("min-h-12 rounded-2xl text-lg font-semibold ring-1 ring-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300", amount === step ? SEGMENT_ON : "bg-white/10 text-white hover:bg-white/15")}>
                        {formatFraction(step)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <NumberDrawerField variant="integer" value={amount} onChange={(next) => setAmount(typeof next === "number" ? next : null)} min={0} max={foodQuantityMax(unit)} step={foodQuantityStep(unit)} unit={legacyUnit ?? t(`live:dayLog.detail.units.${unit}`)} clearable triggerClassName={INK_FIELD} />
                )}
                {unit === "glass" && amount != null && !legacyUnit ? <p className="mt-2 text-sm text-white/75">{t("live:dayLog.detail.glassMl", { ml: convertFoodQuantity(amount, "glass", "ml", { mlPerGlass: mlPerGlass ?? undefined }), per: mlPerGlass ?? 200 })}</p> : null}
                {unit === "pack" && amount != null && gramsPerPack && !legacyUnit ? <p className="mt-2 text-sm text-white/75">{t("live:dayLog.detail.packGrams", { g: packToGrams(amount, gramsPerPack) })}</p> : null}
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/75">{t(chip.isDrink ? "live:dayLog.detail.glassSize" : "live:dayLog.detail.packSize")}</p>
                <NumberDrawerField variant="integer" value={chip.isDrink ? mlPerGlass : gramsPerPack} onChange={(next) => { const v = typeof next === "number" && next > 0 ? next : null; if (chip.isDrink) setMlPerGlass(v); else setGramsPerPack(v); setSizeChanged(true); }} min={0} max={chip.isDrink ? 3000 : 5000} step={chip.isDrink ? 10 : 5} unit={chip.isDrink ? "ml" : "g"} placeholder={chip.isDrink ? "200" : "—"} clearable triggerClassName={INK_FIELD} />
              </div>
              <p className="text-sm leading-snug text-white/75">{t(unitChanged ? "live:dayLog.detail.rememberUnit" : "live:dayLog.detail.keepUnit")}</p>
            </> : null}
            {!readOnly && field === "weight" ? <div className="grid grid-cols-2 gap-3">
              <div><p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/75">{t("live:dayLog.detail.weightKg")}</p><NumberDrawerField variant="integer" value={kg} onChange={(next) => setKg(typeof next === "number" ? next : null)} min={2} max={200} unit="kg" triggerClassName={INK_FIELD} /></div>
              <div><p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/75">{t("live:dayLog.detail.weightG")}</p><NumberDrawerField variant="integer" value={grams} onChange={(next) => setGrams(typeof next === "number" ? next : null)} min={0} max={900} step={100} unit="g" triggerClassName={INK_FIELD} /></div>
            </div> : null}
            {!readOnly && field === "sleep" ? <div><p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/75">{t("live:dayLog.detail.sleep")}</p><div role="group" className="flex gap-1 rounded-full bg-white/10 p-1 ring-1 ring-white/15">{Array.from({ length: SLEEP_SCALE_STEPS }, (_, i) => i + 1).map((step) => <button key={step} type="button" onClick={() => setSleep(step)} aria-pressed={sleep === step} className={cn(SEGMENT, "tabular-nums", sleep === step ? SEGMENT_ON : SEGMENT_OFF)}>{step}</button>)}</div></div> : null}
            {!readOnly && field === "text" ? <div><p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/75">{t("live:dayLog.detail.text")}</p><TextDrawerField value={text} onChange={setText} singleLine={chip.kind !== "note"} triggerClassName={INK_FIELD} /></div> : null}
            {!readOnly && field === "bowel" ? <div><p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/75">{t("live:autolog.chip.bowel")}</p><div role="group" aria-label={t("live:autolog.chip.bowel")} className="grid grid-cols-3 gap-2">{([1, 2, 3] as const).map((step) => <button key={step} type="button" onClick={() => setBowel(step)} aria-pressed={bowel === step} className={cn("flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl text-base font-semibold ring-1 ring-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300", bowel === step ? SEGMENT_ON : "bg-white/10 text-white hover:bg-white/15")}><span aria-hidden className="text-2xl">{t(`live:autolog.scale.bowel.${step}.emoji`)}</span>{t(`live:autolog.scale.bowel.${step}.label`)}</button>)}</div></div> : null}
            {!readOnly && field === "number" ? <div><p className="mb-2 text-sm font-semibold uppercase tracking-wide text-white/75">{chip.unit ? `${t("live:dayLog.detail.text")} (${chip.unit})` : t("live:dayLog.detail.text")}</p><TextDrawerField value={numberValue == null ? "" : String(numberValue).replace(".", i18n.language.startsWith("de") ? "," : ".")} onChange={(next) => setNumberValue(parseNumber(next))} singleLine triggerClassName={INK_FIELD} /></div> : null}
            {readOnly || field === null ? <p className="text-base text-white/80">{t("live:dayLog.detail.readOnly")}</p> : null}
          </div>
          <DrawerFooter className="gap-2">
            {!readOnly && field ? <AsyncButton onClick={save} successToast={t("live:dayLog.detail.saved")} className="min-h-12 w-full rounded-full bg-[#0088F2] text-base font-semibold text-white hover:bg-[#0077d6]">{t("common:save", { defaultValue: "Speichern" })}</AsyncButton> : null}
            {!readOnly && source ? confirmDelete ? <div className="space-y-3 rounded-2xl bg-rose-500/15 p-4 ring-1 ring-rose-300/40"><p className="text-base text-rose-50">{t("live:dayLog.detail.deleteWarning")}</p><div className="flex gap-2"><AsyncButton variant="destructive" onClick={destroy} successToast={t("live:dayLog.detail.deleted")} className="min-h-11 flex-1 rounded-full">{t("live:dayLog.detail.deleteConfirm")}</AsyncButton><Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)} className="min-h-11 flex-1 rounded-full bg-white/10 text-white hover:bg-white/15 hover:text-white">{t("common:cancel")}</Button></div></div> : <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)} className="min-h-11 w-full rounded-full text-rose-300 hover:bg-white/5 hover:text-rose-200"><Trash2 className="mr-2 h-4 w-4" aria-hidden />{t("live:dayLog.detail.delete")}</Button> : null}
          </DrawerFooter>
        </> : null}
      </DrawerContent>
    </Drawer>
  );
}