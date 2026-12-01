/**
 * ItemEnergyField — the shared five-step energy model inside the plan-item drawer.
 *
 * Product contract: an energy edit is a GENERAL statement about the activity,
 * not about today. So the value is written to the activity concept default
 * (`activity_concepts.energy_delta`) and the per-item override is cleared, so
 * every future occurrence inherits it. Only rows without a concept fall back
 * to the per-item override.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerNestedRoot,
  DrawerTitle,
} from "@/components/ui/drawer";
import { EnergyImpactChip } from "@/components/energy/EnergyImpactChip";
import { requestEnergyLedgerReload } from "@/lib/energy/ledgerChipStore";
import { applyItemLedgerMutation } from "@/lib/energy/energyLedgerStore";
import { useEnergyChip } from "@/lib/energy/useEnergyChip";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { setItemEnergyModelV2Fn } from "@/server/energyLedger.functions";
import {
  ENERGY_STEP_V2_DELTA,
  energyStepV2FromDelta,
  isAfterglowTendency,
  isEnergyStepV2,
  type AfterglowTendency,
} from "@elija-os/core/energy/energyModelV2";
import {
  batteryFromStep,
  isAfterBattery,
  isStartFeel,
  resolveTwoAxis,
  type AfterBattery,
  type StartFeel,
} from "@elija-os/core/energy/twoAxisModel";
import { setConceptTwoAxisFn } from "@/server/energyLedger.functions";
import { TwoAxisEnergyEditor } from "@/components/energy/TwoAxisEnergyEditor";

export function ItemEnergyField({
  itemId,
  fallbackId,
  conceptId,
}: {
  itemId: string | null | undefined;
  fallbackId?: string | null;
  /** Concept key or uuid — when present the edit becomes the global default. */
  conceptId?: string | null;
}) {
  const { t } = useTranslation(["planner"]);
  const chip = useEnergyChip(itemId, fallbackId);
  const saveItemModelV2 = useServerFn(setItemEnergyModelV2Fn);
  const [localDelta, setLocalDelta] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const saveTwoAxis = useServerFn(setConceptTwoAxisFn);
  const [demandError, setDemandError] = useState(false);
  const fallbackStep = isEnergyStepV2(chip?.energyStepV2) ? chip.energyStepV2 : energyStepV2FromDelta(chip?.delta ?? 0);
  const [localAxes, setLocalAxes] = useState<{
    feel: StartFeel;
    battery: AfterBattery;
    afterglowOverride: AfterglowTendency | null;
  } | null>(null);

  useEffect(() => {
    setLocalAxes(null);
    setLocalDelta(null);
    setDemandError(false);
  }, [conceptId, itemId, fallbackId]);
  const axes = localAxes ?? {
    feel: isStartFeel(chip?.startFeel) ? chip.startFeel : "nudge",
    battery: isAfterBattery(chip?.afterBattery) ? chip.afterBattery : batteryFromStep(fallbackStep),
    afterglowOverride: isAfterglowTendency(chip?.afterglowOverride) ? chip.afterglowOverride : null,
  };
  const resolved = resolveTwoAxis(axes);
  const stepV2 = resolved.step;

  const saveConceptAxes = useCallback(async (next: typeof axes) => {
    if (!conceptId) return;
    const previous = localAxes;
    setLocalAxes(next);
    setDemandError(false);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("no-session");
      const result = await saveTwoAxis({ data: {
        accessToken,
        conceptId,
        startFeel: next.feel,
        afterBattery: next.battery,
        afterglowOverride: next.afterglowOverride,
        allFamilies: false,
      } });
      if (!result?.ok) throw new Error("not-found");
      requestEnergyLedgerReload();
    } catch {
      setLocalAxes(previous);
      setDemandError(true);
    }
  }, [conceptId, localAxes, saveTwoAxis]);

  const targetId = itemId ?? fallbackId ?? null;
  const delta = localDelta ?? chip?.delta ?? ENERGY_STEP_V2_DELTA[stepV2];
  const step = useMemo(() => energyStepV2FromDelta(delta), [delta]);

  const saveAdHocAxes = useCallback(
    async (next: typeof axes) => {
      const nextResult = resolveTwoAxis(next);
      const nextDelta = ENERGY_STEP_V2_DELTA[nextResult.step];
      const previous = localAxes;
      setLocalAxes(next);
      setLocalDelta(nextDelta);
      if (!targetId) return;
      applyItemLedgerMutation({ kind: "delta", itemId: targetId, delta: nextDelta });
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const result = await saveItemModelV2({ data: {
        accessToken,
        itemId: targetId,
        startFeel: next.feel,
        afterBattery: next.battery,
        afterglowOverride: next.afterglowOverride,
      } });
      if (!result.ok) {
        setLocalAxes(previous);
        requestEnergyLedgerReload();
        setDemandError(true);
        return;
      }
      setDemandError(false);
      requestEnergyLedgerReload();
    },
    [localAxes, saveItemModelV2, targetId],
  );

  // Optimistic / projected demo rows have no durable item id, so there is
  // nothing safe to persist. Real rows should always expose the drawer field.
  if (!targetId) return null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="flex h-auto min-h-14 w-full justify-between rounded-xl border-zinc-300 bg-zinc-100 px-3 py-3 text-left hover:bg-zinc-200"
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-sm font-semibold text-foreground">
            {t("planner:energy.itemField.title")}
          </span>
          <span className="truncate text-sm font-normal text-muted-foreground">
            {chip?.hasOverride && !conceptId
              ? t("planner:energy.itemField.overridden")
              : t("planner:energy.itemField.current", {
                  step: t(`planner:energy.modelV2.steps.${step}`),
                })}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <EnergyImpactChip
            delta={delta}
            label={t("planner:energy.chipAria", {
              label: t("planner:energy.itemField.title"),
              value: delta,
            })}
          />
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </span>
      </Button>

      <DrawerNestedRoot open={open} onOpenChange={setOpen}>
        <DrawerContent className="max-h-[82dvh] bg-card text-card-foreground">
          <DrawerHeader className="text-left">
            <DrawerTitle>{t("planner:energy.itemField.drawerTitle")}</DrawerTitle>
            <DrawerDescription>{t("planner:energy.itemField.help")}</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="glass-slate flex items-center justify-between gap-3 rounded-xl px-3 py-3">
              <span className="min-w-0 text-base font-semibold text-foreground">
                {t(`planner:energy.modelV2.steps.${step}`)}
              </span>
              <EnergyImpactChip
                delta={delta}
                label={t("planner:energy.chipAria", {
                  label: t("planner:energy.itemField.title"),
                  value: delta,
                })}
              />
            </div>
            {conceptId ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {t("planner:energy.modelV2.preferenceHint")}
                </p>
                <TwoAxisEnergyEditor {...axes} onChange={(next) => void saveConceptAxes(next)} />
                {demandError ? (
                  <p className="text-base font-medium text-energy-low">
                    {t("planner:energy.tide.saveFailed")}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="space-y-3">
                <TwoAxisEnergyEditor {...axes} onChange={(next) => void saveAdHocAxes(next)} />
                {demandError ? (
                  <p className="text-base font-medium text-energy-low">{t("planner:energy.tide.saveFailed")}</p>
                ) : null}
              </div>
            )}
          </div>
        </DrawerContent>
      </DrawerNestedRoot>
    </>
  );
}
