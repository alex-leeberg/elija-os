/**
 * LiveSequencePanel — "Reihenfolge heute" inside the parents' battery drawer.
 *
 * Reads the SAME ledger items, order and booked numbers as the battery
 * (`analyzeLiveSequence`), names the next pinch point of the day and shows
 * what one calm 30-minute buffer would change in the model. Read-only: it
 * never edits the plan, so the parent stays the one who decides.
 */
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronRight, Route, Waves, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";

import { analyzeLiveSequence } from "@elija-os/core/energy/tideSequence";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { GlassPanel } from "@/components/ui/glass-panel";
import { openTideOverlay } from "@/lib/energy/tideOverlayStore";
import { shouldOpenOverlay } from "@/lib/navigation/hybridOverlayLink";
import type { EnergyLedgerState } from "@/server/energyLedger.server";

export function LiveSequencePanel({ state }: { state: EnergyLedgerState }) {
  const { t } = useTranslation(["planner"]);
  const insight = useMemo(() => analyzeLiveSequence({ currentCharge: state.currentCharge, items: state.items }), [state.currentCharge, state.items]);
  const conceptOf = useMemo(() => new Map(state.items.map((item) => [item.id, item.conceptId ?? null])), [state.items]);
  if (insight.openCount === 0) return null;

  const stack = insight.nextStack;
  const label = (value: string | null) => value || t("planner:energy.sequence.title");

  return (
    <GlassPanel tone="ink" className="ink-tokens mt-4 rounded-2xl p-4" data-live-sequence>
      <div className="flex items-center gap-2">
        <Route className="h-5 w-5 text-foreground" aria-hidden="true" />
        <h3 className="text-base font-semibold text-foreground">{t("planner:energy.sequence.title")}</h3>
      </div>

      {insight.rated === 0 ? (
        <p className="mt-3 text-base text-muted-foreground">{t("planner:energy.sequence.empty")}</p>
      ) : stack ? (
        <div className="mt-3">
          <p className="text-xs font-bold uppercase tracking-wide text-energy-low">{t("planner:energy.sequence.stackTitle")}</p>
          <div className="mt-2 flex items-start gap-2" aria-hidden="true">
            <StepTile conceptId={conceptOf.get(stack.first.id) ?? null} label={label(stack.first.label)} />
            <span className="mt-3 flex w-16 shrink-0 flex-col items-center gap-1">
              <span className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-dashed border-energy-full text-energy-full">
                <Waves className="h-5 w-5" />
              </span>
              <span className="text-center text-sm font-bold leading-tight text-energy-full">{t("planner:energy.sequence.slot")}</span>
            </span>
            <StepTile conceptId={conceptOf.get(stack.second.id) ?? null} label={label(stack.second.label)} pinch />
          </div>
          <p className="mt-3 text-base text-foreground">
            {t("planner:energy.sequence.stackBody", { first: label(stack.first.label), second: label(stack.second.label) })}
          </p>
          {insight.whatIf ? (
            <p className="mt-1 text-base text-muted-foreground">
              {t("planner:energy.sequence.whatIf", { before: insight.whatIf.before, after: insight.whatIf.after, second: label(stack.second.label) })}
              {insight.whatIf.avoidsTipping ? <span className="font-semibold text-energy-full"> {t("planner:energy.sequence.whatIfAvoids")}</span> : null}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-3 inline-flex items-center gap-2 text-base font-medium text-energy-full">
          <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
          {t("planner:energy.sequence.calm")}
        </p>
      )}

      {insight.rated > 0 ? (
        <p className="mt-3 inline-flex items-center gap-2 text-base text-muted-foreground">
          <Waves className="h-4 w-4 shrink-0" aria-hidden="true" />
          {insight.bridges > 0 ? t("planner:energy.sequence.bridges", { count: insight.bridges }) : t("planner:energy.sequence.bridgesNone")}
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
        <Link
          to="/energie"
          hash="reihenfolge"
          search={{ lang: undefined }}
          onClick={(event) => {
            if (!shouldOpenOverlay(event)) return;
            event.preventDefault();
            openTideOverlay("sequence");
          }}
          className="focus-ring inline-flex min-h-11 items-center gap-1 text-base font-semibold text-foreground underline underline-offset-4"
        >
          {t("planner:energy.sequence.why")}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <span className="text-sm text-muted-foreground">{t("planner:energy.sequence.modelNote")}</span>
      </div>
    </GlassPanel>
  );
}

function StepTile({ conceptId, label, pinch = false }: { conceptId: string | null; label: string; pinch?: boolean }) {
  return (
    <span className="flex w-[4.5rem] shrink-0 flex-col items-center gap-1">
      <span className="relative overflow-hidden rounded-2xl ring-1 ring-border">
        <UniversalIcon source={{ kind: "concept", conceptId: conceptId ?? "", fallbackGlyph: null }} size="lg" crop className="rounded-2xl" />
        {pinch ? (
          <span className="value-energy-minus absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full">
            <Zap className="h-3.5 w-3.5" />
          </span>
        ) : null}
      </span>
      <span className="line-clamp-2 text-center text-sm leading-tight text-foreground">{label}</span>
    </span>
  );
}
