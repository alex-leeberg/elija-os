import type * as React from "react";
/**
 * EnergyEquation — the energy account as ONE flat object.
 *
 *   ▮▮ ▮▮ ▮▮ ▮▮ ▮▮ ▯▯              83 %
 *   ☝︎ manuell anpassen
 *   ( ☀ 50 % )   ( − 12 % ▢▢ )   ( + 18 % ▢▢ )
 *
 * No capsule, no equals sign, no nub: segments, the manual hint, the current
 * value and the three terms all sit directly on the dark Live card. Proximity
 * makes them one object — a frame would only add plastic.
 *
 * `start + plusTotal − minusTotal = current` holds on screen: a manual tap is
 * folded into the side it belongs to, so the row never lies.
 *
 * Bear questions deliberately live outside this equation. The audit trail must
 * remain visible and interactive while a parent considers a suggestion.
 */
import { useEffect, useState } from "react";
import { Pointer } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { EnergyAccount } from "@elija-os/core/energy/account";
import { subscribeEnergyAccountPane } from "@/lib/energy/accountPaneBus";
import { cn } from "@/lib/utils";

import { EnergySegmentBar } from "./EnergySegmentBar";
import { EnergyValuePill } from "./EnergyValuePill";
import { EnergyAccountDrawer, type EnergyAccountPane } from "./EnergyAccountDrawer";


export function EnergyEquation({
  account,
  charge,
  childName,
  forecast,
  onSetCharge,
  onSetStart,
  onUndoTalk,
  readOnly = false,
  className,
  surface = "dark",
  receipts = true,
  layout = "compact",
  onOpenPane,
  afterNow,
}: {
  account: EnergyAccount;
  /** What the segments show right now (may be a pending tap). */
  charge: number;
  /** This tenant's child name — never a fallback name from another family. */
  childName?: string | null;
  forecast?: number | null;
  /** Tap on a segment — the parent card decides what to do with it. */
  onSetCharge?: (charge: number) => void;
  /** Correction of the morning value; omitted for projected days. */
  onSetStart?: (charge: number) => Promise<void> | void;
  /** Parent takes back the energy one Talker sentence booked. */
  onUndoTalk?: (notificationId: string) => void;
  /** Historical statements open receipts but never expose energy controls. */
  readOnly?: boolean;
  className?: string;
  surface?: "dark" | "light";
  /** False for a preview whose whole register owns the tap gesture. */
  receipts?: boolean;
  layout?: "compact" | "cockpit";
  /** Keeps receipt navigation inside an owning energy cockpit. */
  onOpenPane?: (pane: EnergyAccountPane) => void;
  /** Cockpit only: content directly under the big Now box (e.g. vitals). */
  afterNow?: React.ReactNode;
}) {
  const { t } = useTranslation(["planner"]);
  const [pane, setPane] = useState<EnergyAccountPane | null>(null);
  const showBookings = account.hasBookings || account.correction !== 0;

  // A tap on the energy pill of a Talker speech bubble further down the plan
  // opens the matching list here.
  useEffect(() => subscribeEnergyAccountPane((next) => setPane(next)), []);

  if (layout === "cockpit") {
    const openPane = onOpenPane ?? setPane;
    return (
      <div className={cn("min-w-0", className)}>
        <section className="glass-ink-raised rounded-[28px] p-5 sm:p-6">
          <div className="flex items-end justify-between gap-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-foreground/85">
              {t("planner:energy.equation.resultLabel")}
            </p>
            <span className="shrink-0 text-6xl font-bold leading-none tabular-nums text-foreground">
              {Math.round(charge)}<span className="ml-1 text-xl">%</span>
            </span>
          </div>
          <EnergySegmentBar
            charge={charge}
            forecast={forecast}
            size="tall"
            label={t("planner:energy.barLabel")}
            onSetCharge={onSetCharge}
            className="mt-4"
          />
          {!readOnly ? (
            <p className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-full bg-muted px-4 text-base font-semibold text-foreground">
              <Pointer className="h-5 w-5 shrink-0 -rotate-12" aria-hidden="true" />
              {t("planner:energy.equation.manualHint")}
            </p>
          ) : null}
        </section>

        {afterNow}

        <section className="mt-5">
          <p className="px-1 text-xs font-semibold uppercase tracking-wide text-foreground/85">
            {t("planner:energy.account.ledgerTitle")}
          </p>
          <div className="glass-ink-raised mt-2 rounded-[24px] px-3">
            <EnergyValuePill tone="start" value={Math.round(account.start)} label={t("planner:energy.equation.startLabel")} ariaLabel={t("planner:energy.account.startTitle")} onClick={receipts ? () => openPane("start") : undefined} layout="row" />
            <EnergyValuePill tone="minus" value={Math.round(account.minusTotal)} label={t("planner:energy.equation.minusLabel")} ariaLabel={t("planner:energy.account.minusTitle")} entries={account.minusEntries} onClick={receipts ? () => openPane("minus") : undefined} layout="row" />
            <EnergyValuePill tone="plus" value={Math.round(account.plusTotal)} label={t("planner:energy.equation.plusLabel")} ariaLabel={t("planner:energy.account.plusTitle")} entries={account.plusEntries} onClick={receipts ? () => openPane("plus") : undefined} layout="row" />
          </div>
        </section>

        {receipts && !onOpenPane ? <EnergyAccountDrawer account={account} pane={pane} childName={childName} onClose={() => setPane(null)} onSetStart={onSetStart} onUndoTalk={onUndoTalk} readOnly={readOnly} /> : null}
      </div>
    );
  }


  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex min-w-0 items-center gap-3">
        <div className="min-w-0 flex-1">
          <EnergySegmentBar
            charge={charge}
            forecast={forecast}
            label={t("planner:energy.barLabel")}
            onSetCharge={onSetCharge}
          />
          {!readOnly ? (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Pointer className="h-4 w-4 shrink-0 -rotate-12" aria-hidden="true" />
              <span className="min-w-0 truncate">{t("planner:energy.equation.manualHint")}</span>
            </p>
          ) : null}
        </div>
        {/* The result. Same surface, no pill — the number IS the statement. */}
        <span className="shrink-0 text-3xl font-semibold leading-none tabular-nums text-foreground">
          {Math.round(charge)}
          <span className="ml-0.5 text-base font-semibold">%</span>
        </span>
      </div>

      {/* The audit trail: what the day started with, cost and gave back. */}
      <div className="mt-2.5">
        <div className="flex min-w-0 flex-nowrap items-stretch gap-1.5">
          <EnergyValuePill
            tone="start"
            value={Math.round(account.start)}
            label={t("planner:energy.equation.startLabel")}
            ariaLabel={t("planner:energy.account.startTitle")}
             onClick={receipts ? () => setPane("start") : undefined}
            surface={surface}
          />
          {showBookings || readOnly ? (
            <>
               <EnergyValuePill tone="minus" value={Math.round(account.minusTotal)} label={t("planner:energy.equation.minusLabel")} ariaLabel={t("planner:energy.account.minusTitle")} entries={account.minusEntries} onClick={receipts ? () => setPane("minus") : undefined} className="min-w-0 flex-1" surface={surface} />
               <EnergyValuePill tone="plus" value={Math.round(account.plusTotal)} label={t("planner:energy.equation.plusLabel")} ariaLabel={t("planner:energy.account.plusTitle")} entries={account.plusEntries} onClick={receipts ? () => setPane("plus") : undefined} className="min-w-0 flex-1" surface={surface} />
            </>
          ) : null}
        </div>
      </div>

      {receipts ? <EnergyAccountDrawer
        account={account}
        pane={pane}
        childName={childName}
        onClose={() => setPane(null)}
        onSetStart={onSetStart}
        onUndoTalk={onUndoTalk}
        readOnly={readOnly}
      /> : null}
    </div>
  );
}
