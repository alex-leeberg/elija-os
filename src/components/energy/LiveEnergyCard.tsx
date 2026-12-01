/**
 * LiveEnergyCard — the Energy Ledger hero of the parents' Live tab.
 *
 * Replaces the slot the raw Apple Health card used to own: energy first,
 * vital signs as an opt-in expansion (Beta). The bar reacts to the timeline:
 * while the parent scrolls the plan, the ghost segments show the projected
 * charge at the item currently at the top of the viewport.
 *
 * The Live shell is a deep-blue theme, so this card sits on dark glass
 * (`tone="ink"` + `ink-tokens`) — the light glass variant rendered dark text
 * on a dark surface and was unreadable.
 */
import { useCallback, useState } from "react";
import { ArrowLeft, Heart, HeartPulse, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { GlassPanel } from "@/components/ui/glass-panel";
import { EnergyReasonPill } from "./EnergyReasonPill";
import { Button } from "@/components/ui/button";
import { LiveBiometricsCard } from "@/components/admin/LiveBiometricsCard";
import { AppleHealthIngestSection } from "@/components/admin/AppleHealthIngestSection";
import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";
import { BetaBadge } from "@/components/ui/beta-badge";
import { BearQuestionPill } from "@/components/bear/BearQuestionPill";
import { BEAR_PILL_PRIORITY } from "@/lib/bear/bearPillStore";
import { useBearPillSlot } from "@/lib/bear/useBearPillSlot";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { setEnergyStartLevelFn, setEnergyVitalsExpandedFn } from "@/server/energyLedger.functions";
import { useEnergyLedger } from "@/lib/energy/useEnergyLedger";
import { applyLedgerMutation, getLedgerSnapshot } from "@/lib/energy/energyLedgerStore";
import { useKidMessages } from "@/lib/kid/useKidMessages";
import { useDemoSurface } from "@/lib/demo/demoMode";
import { openDemoAiTeaser } from "@/lib/demo/aiTeaserStore";

import { relieveDayFn } from "@/server/dayRelief.functions";
import { cn } from "@/lib/utils";

import { EnergySegmentBar } from "./EnergySegmentBar";
import { openTideOverlay } from "@/lib/energy/tideOverlayStore";
import { EnergyEquation } from "./EnergyEquation";
import { EnergyAccountPaneContent, type EnergyAccountPane } from "./EnergyAccountDrawer";
import { TidePanel } from "./TidePanel";
import { LiveSequencePanel } from "./LiveSequencePanel";

/** Morning afterglow deduction (points) from which relief is offered. */
const AFTERGLOW_RELIEF_THRESHOLD = 15;

export function LiveEnergyCard({
  familyId,
  planDate,
  embedded = false,
  onClose,
}: {
  familyId: string | null;
  planDate: string;
  /** The surrounding Drawer already owns the ink surface and blue edge. */
  embedded?: boolean;
  onClose?: () => void;
}) {
  const { t } = useTranslation(["planner", "live"]);
  const navigate = useNavigate();
  const saveVitals = useServerFn(setEnergyVitalsExpandedFn);
  const saveStart = useServerFn(setEnergyStartLevelFn);

  const relieve = useServerFn(relieveDayFn);
  const demoSurface = useDemoSurface();
  const isDemo = demoSurface.demoChrome;
  const isPublicSandbox = demoSurface.isPublicSandbox;
  // Reuses the Live tab's existing child fetch — the face belongs on the card
  // that talks about this child's energy, no extra request for it.
  const { childPhotoUrl, childName, undoEnergy } = useKidMessages(familyId);

  const { state, account, charge, forecast, previewLabel, reload, setCharge } =
    useEnergyLedger(planDate);
  const [vitalsOpen, setVitalsOpen] = useState<boolean | null>(null);
  const [healthSetupOpen, setHealthSetupOpen] = useState(false);
  const [pendingCharge, setPendingCharge] = useState<number | null>(null);
  const [replanning, setReplanning] = useState<"relieve" | null>(null);
  const [replanDismissed, setReplanDismissed] = useState(false);
  const [pane, setPane] = useState<EnergyAccountPane | null>(null);
  const reduceMotion = useReducedMotion();

  // ONE Bear question at a time: confirming a manual tap outranks the Bear's
  // own "relieve the day?" suggestion.
  // "Ebbe morgen": a big afterglow bill from yesterday offers the same safe
  // relief this morning — a question, never an automatic replan.
  const afterglowBill = (state?.tide?.carryPenalty ?? 0) >= AFTERGLOW_RELIEF_THRESHOLD;
  const reliefWanted = (!!state?.tippingPointLabel || afterglowBill) && !replanDismissed;
  const bearWanted = pendingCharge !== null || reliefWanted;
  const bearOpen = useBearPillSlot(
    "live-energy",
    pendingCharge !== null ? BEAR_PILL_PRIORITY.confirmation : BEAR_PILL_PRIORITY.suggestion,
    bearWanted,
  );

  const expanded = vitalsOpen ?? state?.vitalsExpanded ?? false;

  /**
   * Primary answer to a tipping point: RULE-BASED relief. Drops the heaviest
   * remaining drains (never the past, never fixed appointments) until the
   * forecast is back above the safety floor. Free, deterministic, no AI.
   */
  const handleRelieve = useCallback(async () => {
    if (replanning) return;
    // The public sandbox demonstrates the complete interaction without ever
    // mutating its curated energy account or rebuilding its day. Demo Master
    // remains writable so the founder can verify the real flow there.
    if (isPublicSandbox) {
      setPendingCharge(null);
      setReplanDismissed(true);
      openDemoAiTeaser();
      return;
    }
    setReplanning("relieve");
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      if (pendingCharge !== null) {
        await setCharge(pendingCharge);
        setPendingCharge(null);
      }
      await relieve({ data: { accessToken, planDate, lighter: !state?.tippingPointLabel && afterglowBill } });
      await reload();
    } catch {
      /* locked day / offline — keep the card quiet */
    } finally {
      setReplanning(null);
    }
  }, [afterglowBill, isPublicSandbox, state?.tippingPointLabel, pendingCharge, planDate, relieve, reload, replanning, setCharge]);

  /**
   * Start-pill correction: rewrites the morning value, not the "now" anchor.
   * The whole day re-projects locally first, then the write goes out. A failure
   * is NOT swallowed any more — the drawer turns it into a visible line, AND
   * the optimistic booking is rolled back to the value the day had before, then
   * reconciled with the server. Bar and drawer must never disagree.
   */
  const handleSetStart = useCallback(
    async (next: number) => {
      const previous = getLedgerSnapshot(planDate).state?.startCharge ?? null;
      applyLedgerMutation(planDate, { kind: "startCharge", charge: next });
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("energy-start-no-session");
        await saveStart({ data: { accessToken, planDate, level: next } });
        await reload();
      } catch (err) {
        if (previous != null) {
          applyLedgerMutation(planDate, { kind: "startCharge", charge: previous });
        }
        await reload();
        throw err;
      }
    },
    [planDate, reload, saveStart],
  );

  const toggleVitals = useCallback(async () => {
    const next = !expanded;
    setVitalsOpen(next);
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    await saveVitals({ data: { accessToken, expanded: next } }).catch(() => null);
  }, [expanded, saveVitals]);

  const reasonKey = state?.reasons?.[0] ?? "no_signals";
  // In the demo sandbox the biometrics card renders its synthetic sample data —
  // a "connect Apple Health" prompt there would be a dead end for visitors.
  const showVitalsData = isDemo || !!state?.hasHealthSetup;
  const reduceVitalsMotion = useReducedMotion();
  const vitalsNode = (
    <motion.div
      initial={false}
      animate={expanded ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }}
      transition={{ duration: reduceVitalsMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden"
      aria-hidden={!expanded}
    >
      <div className="pt-4">
        {showVitalsData ? (
          <>
            <div className="mb-2 flex items-center gap-2 px-1">
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-foreground">
                {t("planner:energy.vitals.beta")}
              </span>
              <span className="min-w-0 flex-1 truncate text-base text-muted-foreground">{t("planner:energy.vitals.title")}</span>
            </div>
            <LiveBiometricsCard familyId={familyId} />
          </>
        ) : (
          <div className="glass-ink-raised flex flex-col gap-3 rounded-[24px] p-4">
            <div className="flex items-center gap-3">
              <span className="energy-plastic-button energy-plastic-button--active pointer-events-none" aria-hidden="true">
                <Heart className="h-[22px] w-[22px]" />
              </span>
              <span className="min-w-0 flex-1 text-base font-semibold text-foreground">{t("planner:energy.vitals.placeholderTitle")}</span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-foreground">
                {t("planner:energy.vitals.beta")}
              </span>
            </div>
            <p className="text-base text-muted-foreground">{t("planner:energy.vitals.placeholderBody")}</p>
            <button
              type="button"
              tabIndex={expanded ? 0 : -1}
              onClick={() => (isPublicSandbox ? openDemoAiTeaser() : setHealthSetupOpen(true))}
              className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-bright px-4 text-base font-semibold text-bright-foreground"
            >
              <HeartPulse className="h-5 w-5" aria-hidden="true" />
              {t("planner:energy.vitals.setUp")}
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );

  if (embedded && account && pane) {
    return (
      <motion.div
        key={pane}
        initial={reduceMotion ? false : { x: 24, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.22, ease: [0.22, 0.9, 0.28, 1] }}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <EnergyAccountPaneContent
          key={pane}
          account={account}
          pane={pane}
          childName={childName}
          onSetStart={state?.isProjected ? undefined : handleSetStart}
          onUndoTalk={isPublicSandbox ? (_id: string) => openDemoAiTeaser() : (id) => void undoEnergy(id, planDate)}
          ink
          headerAction={
            <Button type="button" size="icon" variant="ghost" onClick={() => setPane(null)} aria-label={t("planner:energy.account.back")} className="h-11 w-11 shrink-0 rounded-full text-foreground hover:bg-muted hover:text-foreground">
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Button>
          }
        />
      </motion.div>
    );
  }

  return (
    <>
      <GlassPanel
        tone="ink"
        className={cn(
          "ink-tokens rounded-[26px] p-4",
          embedded && "drawer-summary-embedded rounded-none border-0! bg-none! shadow-none! backdrop-blur-none! px-4 pb-6 pt-3 sm:px-6",
        )}
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {/* The child's face instead of a generic pulse glyph: this card is
                about ONE person, and the photo says whose energy it is. */}
            <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-muted ring-2 ring-foreground/80 ring-offset-2 ring-offset-background">
              {childPhotoUrl ? (
                <img
                  src={childPhotoUrl}
                  alt={childName || t("planner:energy.headline")}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              ) : (
                <Heart className="h-5 w-5 text-foreground" aria-hidden="true" />
              )}
            </span>
            {/* Two lines so the name always gets its own full row; only a very
                long name fades out instead of being cut to "E…". */}
            {childName ? (
              <h2 className="min-w-0 leading-tight">
                <span className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("planner:energy.headlineLabel")}
                </span>
                <span className="energy-name-fade block overflow-hidden whitespace-nowrap text-lg font-semibold text-foreground">
                  {childName}
                </span>
              </h2>
            ) : (
              <h2 className="min-w-0 truncate text-lg font-semibold text-foreground">
                {t("planner:energy.headline")}
              </h2>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={openTideOverlay}
              aria-label={t("planner:energy.explainer.title")}
              className="energy-plastic-button focus-ring"
            >
              <InfoGlyph />
            </button>
            <button
              type="button"
              onClick={() => void toggleVitals()}
              aria-expanded={expanded}
              aria-label={t("planner:energy.vitals.toggle")}
              className={cn("energy-plastic-button focus-ring", expanded && "energy-plastic-button--active")}
            >
              <HeartPulse className="h-[22px] w-[22px]" aria-hidden="true" />
            </button>
            {embedded && onClose ? (
              <button type="button" onClick={onClose} aria-label={t("planner:energy.account.close")} className="energy-plastic-button focus-ring">
                <X className="h-[22px] w-[22px]" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {reasonKey !== "no_signals" && reasonKey !== "default" ? (
          <EnergyReasonPill reason={reasonKey} className="mt-3" />
        ) : null}

        {/* One object: segments + hint, the current value on the right, the
            three terms below as the audit trail. The Bear question belongs in
            the status area underneath so this live equation stays visible. */}
        {account ? (
          <EnergyEquation
            className={embedded ? "mt-5" : "mt-3"}
            account={account}
            childName={childName}
            charge={pendingCharge ?? charge}
            forecast={forecast}
            onSetCharge={(next) => setPendingCharge(next)}
            onSetStart={state?.isProjected ? undefined : handleSetStart}
            onUndoTalk={
              isPublicSandbox
                ? (_id: string) => openDemoAiTeaser()
                : (id) => void undoEnergy(id, planDate)
            }
            layout={embedded ? "cockpit" : "compact"}
            onOpenPane={embedded ? setPane : undefined}
            afterNow={embedded ? vitalsNode : undefined}
          />
        ) : (
          <div className="mt-3">
            <EnergySegmentBar
              charge={pendingCharge ?? charge}
              forecast={forecast}
              label={t("planner:energy.barLabel")}
              onSetCharge={(next) => setPendingCharge(next)}
            />
          </div>
        )}

        {/* One stable slot: the question replaces both forecast lines without
            covering the live equation or moving the rest of the card. */}
        <div className="mt-3 min-h-16">
          {bearOpen ? (
            <BearQuestionPill
              open
              question={
                pendingCharge !== null
                  ? t("planner:energy.confirmChargeQuestion")
                  : !state?.tippingPointLabel && afterglowBill
                    ? t("planner:energy.tide.relieveAfterglow", { value: state?.tide?.carryPenalty ?? 0 })
                    : t("planner:energy.relieveQuestion")
              }
              busy={replanning ? "confirm" : null}
              onConfirm={() => void handleRelieve()}
              onDismiss={() => {
                setPendingCharge(null);
                setReplanDismissed(true);
              }}
            />
          ) : (
            <>
              <p className="text-base text-muted-foreground">
                {previewLabel
                  ? t("planner:energy.previewAt", {
                      label: previewLabel,
                      value: forecast ?? charge,
                    })
                  : t("planner:energy.forecastEnd", {
                      value: account?.forecastEnd ?? charge,
                    })}
              </p>

              {state?.tippingPointLabel && pendingCharge === null ? (
                <p className="mt-1 text-base font-medium text-energy-low">
                  {t("planner:energy.tippingPoint", { label: state.tippingPointLabel })}
                </p>
              ) : null}
            </>
          )}
        </div>

        {embedded && state && !state.isProjected ? <LiveSequencePanel state={state} /> : null}

        {embedded && state?.tide ? (
          <TidePanel
            tide={state.tide}
            childName={childName}
            readOnly={isPublicSandbox}
            onChanged={reload}
          />
        ) : null}

        {embedded ? null : vitalsNode}
      </GlassPanel>
      <AdminConfigDrawer
        nested
        open={healthSetupOpen}
        onOpenChange={setHealthSetupOpen}
        hue="rose"
        icon={HeartPulse}
        title={t("planner:energy.vitals.setupTitle")}
        headerAction={<BetaBadge />}
        bare
      >
        <AppleHealthIngestSection getAccessToken={async () => (await getFreshAccessToken()) ?? ""} isAdmin />
      </AdminConfigDrawer>
    </>
  );
}

/** Classic info mark (stem + dot) without its own circle — the button is the circle. */
function InfoGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="6" r="1.6" fill="currentColor" stroke="none" />
      <path d="M10 10.5h2v8.5M10 19h4" />
    </svg>
  );
}
