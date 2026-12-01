/**
 * Quiet Apple-Health style rows for the brain wallet.
 *
 * These rows replace the loud tile row inside the wallet cards: one compact
 * date, capped pictograms that never get clipped, and a calm value column with
 * a chevron. Calendar/heatmap views keep the old tile row.
 */
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { CalendarDays, Check, ChevronRight, CircleDot, FileText, PenLine, Stethoscope } from "lucide-react";

import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { EnergySegmentBar } from "@/components/energy/EnergySegmentBar";
import { isFromLongPress, useLongPress } from "@/hooks/useLongPress";
import { visualThumbs } from "@/lib/timeline/walletGroups";
import { walletRowSummary, walletUpcomingTitle, type WalletRowInput } from "@/lib/timeline/walletRow";
import { cn } from "@/lib/utils";

export type WalletConceptRef = { conceptId: string | null; symbol: string | null; isRoutine: boolean };

export type WalletDayRow = WalletRowInput & {
  dayDate: string;
  planConceptRefs?: WalletConceptRef[];
  planDoneCount?: number;
  futureAppointmentTitles: string[];
  eventSummary: string | null;
  summary: string | null;
};

function compactDate(dayDate: string, locale: string) {
  return new Date(`${dayDate}T12:00:00`).toLocaleDateString(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function Thumbs({ refs, max, inverted = false }: { refs: readonly WalletConceptRef[]; max: number; inverted?: boolean }) {
  const thumbs = visualThumbs(refs, max);
  if (thumbs.visible.length === 0) return null;
  return (
    <span aria-hidden className="flex shrink-0 items-center gap-0.5">
      {thumbs.visible.map((ref, index) => (
        <UniversalIcon
          key={`${ref.conceptId ?? ref.symbol ?? "plan"}-${index}`}
          source={
            ref.isRoutine || !ref.conceptId
              ? { kind: "routine", symbol: ref.symbol }
              : { kind: "concept", conceptId: ref.conceptId, fallbackGlyph: ref.symbol }
          }
          size="sm"
          className="h-6 w-6 rounded-md"
        />
      ))}
      {thumbs.overflow > 0 ? (
        <span className={cn("ml-0.5 text-sm font-semibold tabular-nums", inverted ? "text-foreground" : "text-slate-700")}>+{thumbs.overflow}</span>
      ) : null}
    </span>
  );
}

/** Today's card summary: pictograms plus moments and closing energy. */
export function TodaySummary({ row }: { row: WalletDayRow }) {
  const { t } = useTranslation(["history"]);
  const summary = walletRowSummary(row);
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-1 py-1.5">
      <span className="flex min-w-0 items-center gap-1.5 overflow-hidden">
        <Thumbs refs={row.planConceptRefs ?? []} max={5} />
        {(row.planDoneCount ?? 0) > 0 ? (
          <span className="inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold tabular-nums text-emerald-800">
            <Check className="h-4 w-4" aria-hidden />
            {row.planDoneCount}
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 items-center gap-2 text-sm text-slate-700">
        <span className="tabular-nums">{t("history:timeline.momentsValue", { count: summary.moments })}</span>
        {summary.energyPct !== null ? (
          <span className="tabular-nums">{t("history:timeline.energyValue", { value: summary.energyPct })}</span>
        ) : null}
      </span>
    </div>
  );
}

/** One upcoming day: date, the appointment or letter it opens, chevron. */
export function UpcomingRow({ row, onOpen }: { row: WalletDayRow; onOpen: () => void }) {
  const { t, i18n } = useTranslation(["history"]);
  const title = walletUpcomingTitle(row) ?? t("history:timeline.upcomingUnnamed");
  const Icon = row.documentCount > 0 ? FileText : CalendarDays;
  return (
    <li className="wallet-history-row min-w-0">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${compactDate(row.dayDate, i18n.language)} · ${title}`}
        className="focus-ring grid min-h-11 w-full grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-1 py-2 text-left"
      >
        <Icon className="h-5 w-5 shrink-0 text-slate-700" aria-hidden />
        <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">
          {compactDate(row.dayDate, i18n.language)}
        </span>
        <span className="truncate text-base font-semibold text-slate-900">{title}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-700" aria-hidden />
      </button>
    </li>
  );
}

/** One past day: compact date, capped pictograms, quiet value column. */
export function HistoryRow({
  row,
  onOpen,
  onLongPress,
  selectMode = false,
  isSelected = false,
  highlighted = false,
  inverted = false,
  energySnapshot,
}: {
  row: WalletDayRow;
  onOpen: () => void;
  onLongPress?: () => void;
  selectMode?: boolean;
  isSelected?: boolean;
  highlighted?: boolean;
  inverted?: boolean;
  energySnapshot?: { startCharge: number; endCharge: number } | null;
}) {
  const { t, i18n } = useTranslation(["history"]);
  const longPressFired = useRef(false);
  const longPress = useLongPress(() => {
    longPressFired.current = true;
    onLongPress?.();
  }, { delayMs: 500 });
  const summary = walletRowSummary(row);
  const label = `${compactDate(row.dayDate, i18n.language)} · ${t("history:timeline.momentsValue", {
    count: summary.moments,
  })}`;
  const delta = energySnapshot
    ? Math.round(energySnapshot.endCharge - energySnapshot.startCharge)
    : null;

  return (
    <li className="history-day-surface min-w-0">
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (isFromLongPress(longPressFired)) return;
          onOpen();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpen();
          }
        }}
        {...longPress}
        style={{ touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none" }}
        aria-label={label}
        className={cn(
          "focus-ring grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-3 py-2 text-left",
          highlighted && (inverted ? "bg-muted" : "bg-yellow-100/70"),
          isSelected && "ring-2 ring-blue-500",
        )}
      >
        <span className="flex shrink-0 items-center gap-1.5">
          {selectMode ? (
            <span
              aria-hidden
              className={cn(
                "grid h-5 w-5 place-items-center rounded-full border-2",
                isSelected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground text-transparent",
              )}
            >
              <Check className="h-3 w-3" />
            </span>
          ) : null}
          {summary.medical ? (
            <span
              className={inverted ? "text-foreground" : "text-rose-700"}
              aria-label={t("history:timeline.medical")}
              title={t("history:timeline.medical")}
            >
              <Stethoscope className="h-4 w-4" aria-hidden />
            </span>
          ) : null}

          <span className={cn("text-base font-semibold", inverted ? "text-foreground" : "text-slate-900")}>{compactDate(row.dayDate, i18n.language)}</span>
        </span>

        <span className="wallet-history-thumbs flex min-w-0 items-center gap-1.5 overflow-hidden">
          <Thumbs refs={row.planConceptRefs ?? []} max={4} inverted={inverted} />
        </span>

        <span className={cn("wallet-history-values flex shrink-0 items-center gap-2 text-sm", inverted ? "text-muted-foreground" : "text-slate-700")}>
          {summary.pending > 0 ? (
            <span
              className="inline-flex items-center gap-0.5 tabular-nums"
              title={t("history:timeline.rowAriaPending", { count: summary.pending })}
            >
              <PenLine className="h-4 w-4" aria-hidden />
              {summary.pending}
            </span>
          ) : null}
          <span
            className="inline-flex items-center gap-0.5 tabular-nums"
            title={t("history:timeline.momentsValue", { count: summary.moments })}
          >
            <CircleDot className="h-4 w-4" aria-hidden />
            {summary.moments}
          </span>
          <ChevronRight className="h-4 w-4" aria-hidden />
        </span>
      </div>
      <div className="history-day-energy grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-3 pb-3">
        {energySnapshot ? (
          <>
            <EnergySegmentBar charge={energySnapshot.endCharge} size="compact" label={t("history:timeline.energyReadOnly")} className="min-w-0" />
            <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{Math.round(energySnapshot.endCharge)}%</span>
            <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-sm font-semibold tabular-nums", delta !== null && delta < 0 ? "value-energy-minus" : delta !== null && delta > 0 ? "value-energy-plus" : "pill-energy-neutral")}>
              {delta !== null && delta > 0 ? "+" : delta !== null && delta < 0 ? "−" : "±"}{Math.abs(delta ?? 0)}%
            </span>
          </>
        ) : (
          <>
            <span className="history-energy-empty-track" aria-hidden />
            <span className="col-span-2 text-sm text-muted-foreground">{t("history:timeline.energyUnavailable")}</span>
          </>
        )}
      </div>
    </li>
  );
}
