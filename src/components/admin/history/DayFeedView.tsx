/**
 * DayFeedView — a finished day, exactly as it looked in the Live tab.
 *
 * ONE system: the visual language is the very same `SharedQueueEditor` the Live
 * and Plan surfaces use. The only differences are deliberate:
 *   - white surface instead of the dark blue kid iPad
 *   - `readOnly`: no toolbox, no drag, no ✓ buttons — the day is in stone
 *   - the energy account is shown as the closing statement, not as a control
 *
 * Because the feed IS the live editor, every future improvement of Live shows
 * up here automatically. Never fork this into a second renderer.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { attachKidMessages } from "@elija-os/core/kid/messageAttach";
import {
  attachDayLogChips,
  type DayLogChip,
  HEALTH_LOG_KINDS,
  NUTRITION_LOG_KINDS,
} from "@elija-os/core/dayFeed/logChip";
import { normalizeDaySegment } from "@/lib/planner/daySegments";
import type { PlannerQueueItem } from "@/types/elija";

import { SharedQueueEditor } from "@/components/admin/SharedQueueEditor";
import type { BuilderConcept } from "@/components/admin/BuilderBar";
import { DayLogBoxes } from "@/components/live/DayLogBoxes";
import { DayLogDetailDrawer } from "@/components/live/DayLogDetailDrawer";
import { dispatchOpenDocument } from "@/components/admin/medical/MedicalDocumentDrawerProvider";
import { EnergyEquation } from "@/components/energy/EnergyEquation";
import { GlassPanel } from "@/components/ui/glass-panel";
import { reconcileFrozenEnergyAccount } from "@elija-os/core/energy/account";
import { useDayLog } from "@/lib/dayLog/useDayLog";
import { useDayKidMessages } from "@/lib/kid/useDayKidMessages";
import { useEnergyLedger } from "@/lib/energy/useEnergyLedger";
import {
  AdminSymbolMatrixContext,
  type AdminMatrixAssetForIcon,
} from "@/lib/symbols/useConceptImageMap";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getPlannedDayFn } from "@/server/plannerSync.functions";
import { getAdminSymbols } from "@/server/adminSymbols.functions";
import type { DayEnergySnapshot } from "@/types/daySnapshot";
import { cn } from "@/lib/utils";

/** One switch, five readings of the SAME feed — never a second input system. */
export const DAY_FEED_FILTERS = ["all", "plan", "spoken", "food", "health"] as const;
export type DayFeedFilter = (typeof DAY_FEED_FILTERS)[number];

type DayItemRow = {
  id: string;
  position: number;
  day_segment: string;
  start_time: string | null;
  end_time: string | null;
  activity_concept_id: string | null;
  concept_key?: string | null;
  label: string;
  symbol: string | null;
  min_duration_seconds: number;
  estimated_duration_minutes?: number | null;
  start_time_is_fixed?: boolean | null;
  parent_item_id?: string | null;
  is_routine?: boolean | null;
  routine_color?: string | null;
  source: "ai" | "template" | "manual" | "calendar";
  is_locked: boolean;
  completed_at?: string | null;
  child_vetoed_at?: string | null;
  metadata?: { symbol?: string } | null;
  conceptColor?: string | null;
};

const ALLOWED_CONCEPT_COLORS = ["blue", "pink", "mint", "peach", "lavender"] as const;

function rowToItem(row: DayItemRow, idx: number): PlannerQueueItem {
  const raw = row.conceptColor;
  const conceptColor =
    typeof raw === "string" && (ALLOWED_CONCEPT_COLORS as readonly string[]).includes(raw)
      ? raw
      : null;
  return {
    id: row.id,
    plannedDayItemId: row.id,
    conceptId: row.concept_key ?? row.activity_concept_id ?? row.id,
    label: row.label,
    symbol: row.symbol ?? row.metadata?.symbol ?? "□",
    status: row.completed_at ? "completed" : "later",
    vetoedAt: row.child_vetoed_at ?? null,
    position: idx,
    daySegment: normalizeDaySegment(row.day_segment),
    startTime: row.start_time ? row.start_time.slice(0, 5) : undefined,
    endTime: row.end_time ? row.end_time.slice(0, 5) : undefined,
    minDurationSeconds: row.min_duration_seconds ?? 0,
    estimatedDurationMinutes: row.estimated_duration_minutes ?? undefined,
    startTimeIsFixed: !!row.start_time_is_fixed,
    parentItemId: row.parent_item_id ?? null,
    isRoutine: !!row.is_routine,
    routineColor: row.routine_color ?? null,
    conceptColor,
    isLocked: !!row.is_locked,
    source: row.source,
    updatedAt: row.completed_at ?? new Date().toISOString(),
  };
}

export function DayFeedView({
  dayKey,
  filter = "all",
  className,
  dominantSymbolSetId = null,
  energySnapshot = null,
}: {
  dayKey: string;
  filter?: DayFeedFilter;
  className?: string;
  dominantSymbolSetId?: string | null;
  energySnapshot?: DayEnergySnapshot | null;
}) {
  const { t } = useTranslation(["history", "planner"]);
  const loadDay = useServerFn(getPlannedDayFn);
  const loadSymbols = useServerFn(getAdminSymbols);
  const [items, setItems] = useState<PlannerQueueItem[]>([]);
  const [historicalMatrix, setHistoricalMatrix] = useState<AdminMatrixAssetForIcon[] | null>(null);
  const [concepts, setConcepts] = useState<BuilderConcept[]>([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const res = (await loadDay({ data: { accessToken, planDate: dayKey } })) as {
        items?: DayItemRow[];
      } | null;
      const rows = (res?.items ?? []) as DayItemRow[];
      setItems(rows.map((row, idx) => rowToItem(row, idx)));
    } catch {
      setItems([]);
    } finally {
      setLoaded(true);
    }
  }, [dayKey, loadDay]);

  useEffect(() => {
    setLoaded(false);
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    if (!dominantSymbolSetId) {
      setHistoricalMatrix(null);
    }
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      try {
        const state = await loadSymbols({
          data: { accessToken, selectedSetId: dominantSymbolSetId },
        });
        if (!cancelled) {
          setHistoricalMatrix(dominantSymbolSetId ? (state.matrixAssets ?? []) : null);
          setConcepts(
            (state.concepts ?? []).map((concept: {
              id: string;
              label: string;
              conceptKey: string;
              tags?: string[];
              defaultMinDurationSeconds?: number;
              defaultEstimatedDurationMinutes?: number | null;
              energyDelta?: number | null;
            }) => ({
              conceptId: concept.conceptKey,
              label: concept.label,
              glyph: concept.conceptKey,
              tags: concept.tags ?? [],
              defaultMinDurationSeconds: concept.defaultMinDurationSeconds ?? 0,
              defaultEstimatedDurationMinutes: concept.defaultEstimatedDurationMinutes ?? null,
              energyDelta:
                typeof concept.energyDelta === "number"
                  ? concept.energyDelta
                  : null,
            })),
          );
        }
      } catch {
        // Signed image URLs can briefly fail while a session refreshes. Retry
        // exactly once; after that UniversalIcon owns the stable fallback.
        try {
          const retryToken = await getFreshAccessToken();
          if (!retryToken) throw new Error("symbol-auth-required");
          const state = await loadSymbols({ data: { accessToken: retryToken, selectedSetId: dominantSymbolSetId } });
          if (!cancelled) setHistoricalMatrix(dominantSymbolSetId ? (state.matrixAssets ?? []) : null);
        } catch {
          if (!cancelled) setHistoricalMatrix(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dominantSymbolSetId, loadSymbols]);

  const kid = useDayKidMessages(dayKey);
  /* The record stays correctable: a wrong pill in the past is worse than a
   * missing one, so the same detail drawer as in Live opens here too. */
  const [openChip, setOpenChip] = useState<DayLogChip | null>(null);
  const openDayLogChip = useCallback((chip: DayLogChip) => {
    if (chip.source === "documents_registry") {
      dispatchOpenDocument(chip.id, dayKey, { readOnly: true });
      return;
    }
    setOpenChip(chip);
  }, [dayKey]);
  const dayLog = useDayLog(dayKey);
  const { account, charge } = useEnergyLedger(dayKey, { trackScroll: false });
  // Closed days use the exact same resolved, write-once statement as the
  // compact History row. Never silently derive a second value in the drawer.
  const closingAccount = energySnapshot && account
    ? reconcileFrozenEnergyAccount(account, energySnapshot)
    : null;
  const closingCharge = energySnapshot?.endCharge ?? charge;

  const attachedMessages = useMemo(
    () =>
      attachKidMessages(
        items.map((item) => ({
          id: item.id,
          label: item.label,
          startTime: item.startTime ?? null,
          vetoedAt: item.vetoedAt ?? null,
          completedAt: item.completedAt ?? null,
          parentItemId: item.parentItemId ?? null,
        })),
        kid.messages.map((msg) => ({
          ...msg,
          duringActivity: msg.spokenDuringActivity && !!msg.plannedDayItemId,
        })),
      ),
    [items, kid.messages],
  );

  const visibleChips = useMemo(() => {
    if (filter === "food") return dayLog.chips.filter((c) => NUTRITION_LOG_KINDS.includes(c.kind));
    if (filter === "health") return dayLog.chips.filter((c) => HEALTH_LOG_KINDS.includes(c.kind));
    if (filter === "all") return dayLog.chips;
    return [];
  }, [dayLog.chips, filter]);

  const attachedLog = useMemo(
    () => attachDayLogChips(items.map((item) => ({ id: item.id, parentItemId: item.parentItemId ?? null })), visibleChips),
    [items, visibleChips],
  );

  const showMessages = filter === "all" || filter === "spoken";
  const emptyMessageMap = useMemo(() => new Map(), []);

  const feed = (
    <SharedQueueEditor
      items={items}
      concepts={concepts}
      mode="live"
      readOnly
      dayClass="past"
      theme="default"
      kidMessagesBefore={showMessages ? attachedMessages.before : emptyMessageMap}
      kidMessagesAfter={showMessages ? attachedMessages.after : emptyMessageMap}
      childName={kid.childName}
      childPhotoUrl={kid.childPhotoUrl}
      dayLogByRow={attachedLog.byRow}
      onOpenDayLogChip={openDayLogChip}
      onReorder={() => {}}
      onPatch={() => {}}
      onDropConcept={() => {}}
    />
  );

  if (!loaded) {
    return (
      <div className={cn("space-y-2", className)} aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-200/70" />
        ))}
      </div>
    );
  }

  const nothingLogged = items.length === 0 && kid.messages.length === 0 && dayLog.chips.length === 0;

  return (
    <div className={cn("space-y-3", className)}>
      {/* Closing statement of the day — same object as in Live, in stone. */}
      {closingAccount ? (
        <GlassPanel tone="slate" className="px-3 py-2">
          <EnergyEquation
            account={closingAccount}
            charge={closingCharge}
            childName={kid.childName}
            readOnly
            surface="light"
          />
        </GlassPanel>
      ) : null}

      {nothingLogged ? (
        <p className="rounded-2xl border border-slate-900/10 bg-white/70 px-4 py-6 text-center text-base text-slate-700">
          {t("history:dayFeed.empty")}
        </p>
      ) : (
        historicalMatrix ? (
          <AdminSymbolMatrixContext.Provider value={historicalMatrix}>
            {feed}
          </AdminSymbolMatrixContext.Provider>
        ) : (
          feed
        )
      )}

      {/* What the whole day recorded, regardless of which card it hung on. */}
      {filter === "all" || filter === "food" || filter === "health" ? (
        <div className="mx-auto w-full md:max-w-4xl">
          <DayLogBoxes chips={visibleChips} onOpen={openDayLogChip} surface="light" />
        </div>
      ) : null}

      <DayLogDetailDrawer
        chip={openChip}
        onOpenChange={(open) => {
          if (!open) setOpenChip(null);
        }}
        onChanged={() => void load()}
        readOnly
      />
    </div>
  );
}
