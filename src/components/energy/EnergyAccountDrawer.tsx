/**
 * EnergyAccountDrawer — the receipt behind one term of the energy equation.
 *
 * Three panes, one shell. The pane is recognisable by the same filled dot the
 * pill carries (grey sunrise / red minus / green plus) plus a whisper of tint —
 * no coloured glass, no header collage.
 *
 * The rows are NOT reinvented: `<PlanEntryRow>` is the reading variant of the
 * Live plan row, so picture, title, time and "Erledigt" badge look exactly like
 * they do in the plan. Only rows that really happened are listed; vetoed rows
 * are shown as "booked nothing" so the protocol stays honest. The sum line is
 * deliberately absent — the equation on the card already states it.
 */
import { useState, type ReactNode } from "react";
import { Check, DoorOpen, HeartPulse, MessageCircle, Minus, Moon, Plus, Pointer, Smile, Sunrise, TrendingDown, Waves } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { PlanEntryRow } from "@/components/planner/PlanEntryRow";
import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { EnergySegmentBar } from "@/components/energy/EnergySegmentBar";
import type { AccountEntry, EnergyAccount } from "@elija-os/core/energy/account";
import { energyErrorDetail, energyErrorReason } from "@/lib/energy/energyErrorMessage";
import { cn } from "@/lib/utils";

export type EnergyAccountPane = "start" | "minus" | "plus";

const PANE_TINT: Record<EnergyAccountPane, string> = {
  start: "tint-energy-start",
  minus: "tint-energy-minus",
  plus: "tint-energy-plus",
};

const PANE_DOT: Record<EnergyAccountPane, string> = {
  start: "dot-energy-start",
  minus: "dot-energy-minus",
  plus: "dot-energy-plus",
};

const PANE_ICON: Record<EnergyAccountPane, typeof Sunrise> = {
  start: Sunrise,
  minus: Minus,
  plus: Plus,
};

export function EnergyAccountPaneDot({ pane }: { pane: EnergyAccountPane }) {
  const Icon = PANE_ICON[pane];
  return (
    <span
      aria-hidden
      className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full", PANE_DOT[pane])}
    >
      <Icon className="h-5 w-5" />
    </span>
  );
}

/** The coloured number that closes every row in a booking pane. */
function RowValue({ pane, value }: { pane: "minus" | "plus"; value: number }) {
  return (
    <span
      className={cn(
        "inline-flex min-h-8 items-center rounded-full px-2.5 text-base font-semibold tabular-nums",
        pane === "minus" ? "value-energy-minus" : "value-energy-plus",
      )}
    >
      {pane === "minus" ? "− " : "+ "}
      {value}
      <span className="ml-0.5 text-xs font-semibold uppercase">%</span>
    </span>
  );
}

function EntryRow({
  entry,
  pane,
  childName,
  onUndoTalk,
}: {
  entry: AccountEntry;
  pane: "minus" | "plus";
  /** Real name of THIS tenant's child; empty when no profile name is stored. */
  childName?: string | null;
  onUndoTalk?: (notificationId: string) => void;
}) {
  const { t } = useTranslation(["planner"]);
  const value = Math.abs(Math.round(entry.delta));
  const time = entry.startTime ? entry.startTime.slice(0, 5) : null;

  // The manual tap has no picture and no plan row — it gets its own honest
  // line so the pane's numbers add up to what the card shows.
  if (entry.kind === "correction") {
    return (
      <li
        className={cn(
          "flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2",
          pane === "minus" ? "row-energy-minus" : "row-energy-plus",
        )}
      >
        <span
          aria-hidden
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/80"
        >
          <Pointer className="h-5 w-5 -rotate-12 text-slate-700" />
        </span>
        <span className="min-w-0 flex-1 truncate text-base font-semibold text-slate-800">
          {t("planner:energy.account.manualRow")}
        </span>
        <RowValue pane={pane} value={value} />
      </li>
    );
  }

  /**
   * A Talker sentence the child booked itself. It is not a plan row, so it gets
   * its own honest line — with the exact undo the parent needs to stay ON the
   * loop instead of IN it.
   */
  /** Hard start: a smaller receipt pill that visually belongs to the next row. */
  if (entry.kind === "transition") {
    return (
      <li className="row-energy-minus relative ml-10 flex min-h-11 items-center gap-2 rounded-2xl px-3 py-1.5 before:absolute before:left-[-1.5rem] before:top-1/2 before:h-px before:w-5 before:bg-energy-low/40">
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/80">
          <DoorOpen className="h-4 w-4 text-slate-700" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-800">
            {t("planner:energy.account.transitionRow")}
            <span aria-hidden="true"> {value >= 6 ? "💥" : "😣"}</span>
          </span>
          <span className="block truncate text-sm text-slate-700">
            {entry.label ?? t("planner:energy.account.unnamed")}
          </span>
        </span>
        <RowValue pane="minus" value={value} />
      </li>
    );
  }

  if (entry.kind === "talk") {
    const notificationId = entry.id.startsWith("talk:") ? entry.id.slice(5) : entry.id;
    return (
      <li
        className={cn(
          "flex min-h-14 flex-wrap items-center gap-2 rounded-2xl px-3 py-2",
          pane === "minus" ? "row-energy-minus" : "row-energy-plus",
        )}
      >
        <span
          aria-hidden
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/80"
        >
          <MessageCircle className="h-5 w-5 text-slate-700" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-slate-800">
            {entry.label ?? t("planner:energy.account.unnamed")}
          </span>
          <span className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
            {childName && childName.trim().length > 0
              ? t("planner:energy.account.talkRowNamed", { name: childName.trim() })
              : t("planner:energy.account.talkRowGeneric")}
            {entry.completedAt ? ` · ${entry.completedAt.slice(11, 16)}` : ""}
          </span>
        </span>
        <RowValue pane={pane} value={value} />
        {onUndoTalk ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => onUndoTalk(notificationId)}
            className="focus-ring min-h-11 rounded-full px-3 text-sm font-semibold text-slate-800 underline underline-offset-4"
          >
            {t("planner:energy.account.talkUndo")}
          </Button>
        ) : null}
      </li>
    );
  }

  return (
    <li>
      <PlanEntryRow
        conceptId={entry.conceptId}
        symbol={entry.symbol}
        label={entry.label ?? t("planner:energy.account.unnamed")}
        className={pane === "minus" ? "row-energy-minus" : "row-energy-plus"}
        badges={
          <>
            {time ? <span className="text-sm tabular-nums text-slate-700">{time}</span> : null}
            {entry.axisEmoji ? (
              <span className="text-sm" aria-hidden="true">{entry.axisEmoji}</span>
            ) : null}
            {entry.vetoed ? (
              <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-slate-700">
                {t("planner:energy.account.vetoBooksNothing")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-slate-700">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {t("planner:queueEditor.doneBadge")}
              </span>
            )}
          </>
        }
        right={<RowValue pane={pane} value={value} />}
      />
    </li>
  );
}

export function EnergyAccountDrawer({
  account,
  pane,
  childName,
  onClose,
  onSetStart: onSetStartProp,
  onUndoTalk: onUndoTalkProp,
  readOnly = false,
}: {
  account: EnergyAccount;
  pane: EnergyAccountPane | null;
  childName?: string | null;
  onClose: () => void;
  onSetStart?: (charge: number) => Promise<void> | void;
  onUndoTalk?: (notificationId: string) => void;
  /** A closed day is a receipt: no start correction, no undo — whatever the
   *  caller happens to hand in. The read-only mode is the last word. */
  readOnly?: boolean;
}) {
  if (!pane) return null;

  return (
    <Drawer
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      {/* Height follows the content: the shell is a column that never grows
          past 85vh, and only the body scrolls — and only when it has to. No
          empty space under a short list. */}
      <DrawerContent className={cn("max-h-[85vh]", PANE_TINT[pane])}>
        <EnergyAccountPaneContent
          account={account}
          pane={pane}
          childName={childName}
          onSetStart={onSetStartProp}
          onUndoTalk={onUndoTalkProp}
          readOnly={readOnly}
        />
      </DrawerContent>
    </Drawer>
  );
}

export function EnergyAccountPaneContent({
  account,
  pane,
  childName,
  onSetStart: onSetStartProp,
  onUndoTalk: onUndoTalkProp,
  readOnly = false,
  headerAction,
  ink = false,
}: {
  account: EnergyAccount;
  pane: EnergyAccountPane;
  childName?: string | null;
  onSetStart?: (charge: number) => Promise<void> | void;
  onUndoTalk?: (notificationId: string) => void;
  readOnly?: boolean;
  headerAction?: ReactNode;
  ink?: boolean;
}) {
  const { t } = useTranslation(["planner"]);
  const [draft, setDraft] = useState<number | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const onSetStart = readOnly ? undefined : onSetStartProp;
  const onUndoTalk = readOnly ? undefined : onUndoTalkProp;
  const entries = pane === "minus" ? account.minusEntries : pane === "plus" ? account.plusEntries : [];

  const applyStart = async (next: number) => {
    setPending(null);
    setFailed(null);
    try {
      await onSetStart?.(next);
      setDraft(next);
    } catch (err) {
      const detail = energyErrorDetail(err);
      setFailed([t(`planner:energy.account.errors.${energyErrorReason(err)}`), ...(detail ? [detail] : [])].join(" "));
      setDraft(null);
    }
  };

  return (
    <>
      <DrawerHeader className={cn("text-left", ink && "border-b border-border/70")}>
        <div className="flex min-w-0 items-center gap-3">
          {headerAction}
          <EnergyAccountPaneDot pane={pane} />
          <DrawerTitle className={cn("min-w-0 flex-1 truncate", ink && "text-foreground")}>
            {t(`planner:energy.account.${pane}Title`)}
          </DrawerTitle>
        </div>
        <DrawerDescription className={cn("mt-1", ink && "text-muted-foreground")}>
          {t(`planner:energy.account.${pane}Body`)}
        </DrawerDescription>
      </DrawerHeader>
      <div className={cn("min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4", ink && "text-foreground")}>
          {pane === "start" ? (
            <>
              <p className={cn("text-lg leading-relaxed", ink ? "text-foreground" : "text-slate-800")}>
                {t("planner:energy.account.startValue", {
                  value: draft ?? Math.round(account.start),
                })}
              </p>
              {account.startParts && account.startParts.length > 0 ? (
                <section className="space-y-2 rounded-2xl bg-white/70 p-3 ring-1 ring-slate-900/10" aria-label={t("planner:energy.account.logbookTitle")}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">{t("planner:energy.account.logbookTitle")}</p>
                  <div className="flex items-center justify-between gap-3 text-base text-slate-800">
                    <span>{t("planner:energy.account.logbookBase")}</span>
                    <span className="font-semibold tabular-nums">100 %</span>
                  </div>
                  {account.startParts.map((part) => {
                    const Icon = part.kind === "sleep" ? Moon : part.kind === "mood" ? Smile : part.kind === "burnout" ? TrendingDown : HeartPulse;
                    return (
                      <div key={part.kind} className={cn("flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2", part.delta < 0 ? "row-energy-minus" : part.delta > 0 ? "row-energy-plus" : "bg-slate-900/5")}>
                        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/80">
                          <Icon className="h-5 w-5 text-slate-700" />
                        </span>
                        <span className="min-w-0 flex-1 text-base font-semibold text-slate-800">
                          {t(`planner:energy.account.part.${part.kind}`, { value: part.value })}
                        </span>
                        {part.delta === 0 ? (
                          <span className="shrink-0 text-base font-semibold tabular-nums text-slate-700">±0 %</span>
                        ) : (
                          <RowValue pane={part.delta < 0 ? "minus" : "plus"} value={Math.abs(Math.round(part.delta))} />
                        )}
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between gap-3 border-t border-slate-900/10 pt-2 text-base font-semibold text-slate-900">
                    <span>{t("planner:energy.account.logbookResult")}</span>
                    <span className="tabular-nums">{Math.round(100 + account.startParts.reduce((sum, p) => sum + p.delta, 0))} %</span>
                  </div>
                </section>
              ) : null}
              {account.carry ? (
                <section className="space-y-3 rounded-2xl bg-white/70 p-3 ring-1 ring-slate-900/10" aria-label={t("planner:energy.account.carryTitle")}>
                  <div className="flex items-center justify-between gap-3 text-base text-slate-800">
                    <span>{t("planner:energy.account.carryBefore")}</span>
                    <span className="font-semibold tabular-nums">{Math.round(account.start + account.carry.penalty)} %</span>
                  </div>
                  <div className="row-energy-minus flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2">
                    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/80">
                      <Waves className="h-5 w-5 text-slate-700" />
                    </span>
                    <span className="min-w-0 flex-1 text-base font-semibold text-slate-800">
                      {t("planner:energy.account.carryRow")}
                    </span>
                    <RowValue pane="minus" value={Math.round(account.carry.penalty)} />
                  </div>
                  <p className="text-base leading-relaxed text-slate-700">{t("planner:energy.account.carryExplain")}</p>
                  {account.carry.causes.length > 0 ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">{t("planner:energy.account.carryCauses")}</p>
                      <ul className="mt-1 space-y-1">
                        {account.carry.causes.map((c) => (
                          <li key={c.label} className="flex items-center justify-between gap-3 text-base text-slate-800">
                            <span className="min-w-0 truncate">{c.label}</span>
                            <span className="shrink-0 tabular-nums text-slate-700">
                              {c.delta < 0 ? "−" : "+"}{Math.abs(Math.round(c.delta))} · {t("planner:energy.account.carryCauseShare", { value: Math.round(c.afterglow) })}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3 border-t border-slate-900/10 pt-2 text-base font-semibold text-slate-900">
                    <span>{t("planner:energy.account.carryResult")}</span>
                    <span className="tabular-nums">{Math.round(account.start)} %</span>
                  </div>
                </section>
              ) : null}
              {/* The manual correction is no longer explained here — it is a
                  real row in the minus/plus pane it belongs to. */}

              {onSetStart ? (
                <div className="space-y-2">
                  <p className={cn("text-xs font-semibold uppercase tracking-wide", ink ? "text-muted-foreground" : "text-slate-700")}>
                    {t("planner:energy.account.startEdit")}
                  </p>
                  {/* 44px ladder: the 20px band was hard to hit on a phone. */}
                  <EnergySegmentBar
                    charge={pending ?? draft ?? account.start}
                    size="tall"
                    label={t("planner:energy.account.startEdit")}
                    onSetCharge={(next) => {
                      setFailed(null);
                      setPending(next);
                    }}
                  />
                  {pending !== null ? (
                    <div className="space-y-2">
                      <p className={cn("text-base font-medium", ink ? "text-foreground" : "text-slate-800")}>
                        {t("planner:energy.account.startConfirm", { value: pending })}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <AsyncButton className="min-h-11" onClick={() => applyStart(pending)}>
                          {t("planner:energy.account.startConfirmYes")}
                        </AsyncButton>
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-11"
                          onClick={() => setPending(null)}
                        >
                          {t("planner:energy.account.startConfirmNo")}
                        </Button>
                      </div>
                    </div>
                  ) : failed ? (
                    <div className="space-y-1">
                      <p className="text-base font-medium text-energy-low">
                        {t("planner:energy.account.startSaveFailed")}
                      </p>
                      <p className="break-words text-sm text-slate-700">{failed}</p>
                    </div>
                  ) : draft !== null ? (
                    <p className={cn("inline-flex items-center gap-1.5 text-base font-medium", ink ? "text-foreground" : "text-slate-800")}>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      {t("planner:energy.account.startSaved", { value: draft })}
                    </p>
                  ) : (
                    <p className={cn("text-base", ink ? "text-muted-foreground" : "text-slate-700")}>
                      {t("planner:energy.account.startEditHint")}
                    </p>
                  )}
                </div>
              ) : null}
            </>
          ) : entries.length === 0 ? (
            <p className={cn("text-base", ink ? "text-muted-foreground" : "text-slate-700")}>{t("planner:energy.account.empty")}</p>
          ) : (
            <ul className="space-y-2">
              {entries.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  pane={pane}
                  childName={childName}
                  onUndoTalk={onUndoTalk}
                />
              ))}
            </ul>
          )}

          {pane !== "start" && account.neutralCount > 0 ? (
            <p className={cn("text-base", ink ? "text-muted-foreground" : "text-slate-700")}>
              {t("planner:energy.account.neutralCount", { count: account.neutralCount })}
            </p>
          ) : null}
      </div>
    </>
  );
}
