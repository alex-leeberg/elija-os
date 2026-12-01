/**
 * KidEnergyRibbon — the child-facing "Life Bar".
 *
 * Deliberately mute: a thin white segment strip at the very top of the Kid
 * View canvas, no numbers, no labels. A tap on a segment does not rewrite the
 * day on its own — it stages the new level and opens a Bear pill with a single
 * checkmark. Confirming saves the level and lets the Bear replan the rest of
 * the day; ignoring the pill leaves everything as it was.
 *
 * CONTRACT: the ribbon reads the SHARED ledger snapshot (`useEnergyLedger`),
 * exactly like the parent Live card. The old private 2-minute poll made the two
 * surfaces disagree for up to two minutes after every tick-off or veto.
 */
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { useElijaDayKey } from "@/lib/planner/useElijaDayKey";
import { useLiveState } from "@/lib/live/LiveStateProvider";
import { relieveDayFn } from "@/server/dayRelief.functions";
import { useEnergyLedger } from "@/lib/energy/useEnergyLedger";
import { BearQuestionPill } from "@/components/bear/BearQuestionPill";
import { BEAR_PILL_PRIORITY } from "@/lib/bear/bearPillStore";
import { useBearPillSlot } from "@/lib/bear/useBearPillSlot";

import { EnergySegmentBar } from "./EnergySegmentBar";


export function KidEnergyRibbon({ enabled = true }: { enabled?: boolean }) {
  const { t } = useTranslation(["planner"]);
  const relieve = useServerFn(relieveDayFn);
  // Ticks across the 03:00 rollover and follows the parent look-ahead, so the
  // ribbon can never book energy on a day the cards no longer show.
  const dayKey = useElijaDayKey();
  const { liveDayKey } = useLiveState();
  const planDate = liveDayKey ?? dayKey;
  const ledger = useEnergyLedger(planDate, { trackScroll: false });
  const [pending, setPending] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const confirm = useCallback(async () => {
    if (pending == null || busy) return;
    setBusy(true);
    try {
      await ledger.setCharge(pending);
      // Demo projection: no server day exists, the overlay already carries it.
      if (!ledger.state?.isProjected) {
        const accessToken = await getFreshAccessToken();
        // Rule-based relief, clipped to "now": nothing already done is touched
        // and no AI budget is spent on a child's tap.
        if (accessToken) await relieve({ data: { accessToken, planDate } }).catch(() => null);
        await ledger.reload();
      }
    } catch {
      /* keep the Kid surface silent on failure */
    } finally {
      setBusy(false);
      setPending(null);
    }
  }, [busy, ledger, pending, planDate, relieve]);

  // Confirming a tap is a confirmation, so it outranks any Bear suggestion the
  // Kid canvas may be showing at the same moment.
  const pillOpen = useBearPillSlot(
    "kid-energy",
    BEAR_PILL_PRIORITY.confirmation,
    pending != null,
  );

  if (!enabled || ledger.state == null) return null;

  return (
    <div className="relative px-3 pt-2">
      <EnergySegmentBar
        charge={pending ?? ledger.charge}
        tone="kid"
        label={t("planner:energy.kidBarLabel")}
        onSetCharge={(next) => setPending(next)}
      />

      {/* Overlays the canvas below instead of pushing the day down. */}
      <div className="absolute left-3 right-3 top-full z-20 pt-2">
        <BearQuestionPill
          open={pillOpen}
          question={t("planner:energy.kidConfirm")}
          busy={busy ? "confirm" : null}
          onConfirm={() => void confirm()}
          onDismiss={() => setPending(null)}
        />
      </div>
    </div>
  );
}


