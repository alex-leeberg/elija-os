/**
 * Compact Recharts tooltip for the Somatogram. Shows only:
 *   - Age (years OR months — never both)
 *   - Exact calendar date in brackets, e.g. (15.06.2026)
 *   - Child's value (when present)
 *   - "BELOW P3" warning pill (when applicable)
 *   - Info icon → opens the full percentile drawer
 *
 * The default Recharts tooltip lists all 9 percentile lines, which covers
 * the entire chart on mobile. This trims it to the clinically essential
 * data and offloads the full breakdown to a drawer.
 */
import { Activity, FileText, Info } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Z_PERCENTILES, type PercentileKey } from "@/lib/medical/kiggs/lms";
import { formatProvenance } from "@/lib/medical/provenanceLabel";
import {
  dateFromDobAndAgeMonths,
  formatAgeWithDate,
} from "@/lib/medical/formatAgeWithDate";
import type { PercentileDetailsPayload } from "./PercentileDetailsDrawer";

type TooltipPayloadEntry = {
  dataKey?: string | number;
  value?: number;
  payload?: Record<string, number | string | undefined>;
};

type Props = {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: number;
  unit: string;
  /** Child date of birth — used to derive the calendar date when the
   *  observation row carries no explicit `observedAt`. */
  dateOfBirth?: string | null;
  onOpenDetails: (p: PercentileDetailsPayload) => void;
  /** Snap mode: when provided, takes precedence over Recharts payload. */
  rowOverride?: Record<string, number | string | null | undefined> | null;
  ageMonthsOverride?: number | null;
};

export function CompactTooltip({
  active,
  payload,
  label,
  unit,
  dateOfBirth = null,
  onOpenDetails,
  rowOverride,
  ageMonthsOverride,
}: Props) {
  const { t } = useTranslation("history");
  const snapped =
    rowOverride && typeof ageMonthsOverride === "number"
      ? { row: rowOverride, ageMonths: ageMonthsOverride }
      : null;
  if (!snapped) {
    if (!active || !payload || payload.length === 0 || typeof label !== "number") {
      return null;
    }
  }

  const row = (snapped?.row ?? payload?.[0]?.payload ?? {}) as Record<
    string,
    number | string | null | undefined
  >;
  const effectiveLabel = (snapped?.ageMonths ?? (label as number)) as number;
  const childValue =
    typeof row.child === "number"
      ? row.child
      : typeof row.childRed === "number"
        ? row.childRed
        : null;
  const p3 = typeof row.P3 === "number" ? row.P3 : undefined;
  const belowP3 = childValue !== null && typeof p3 === "number" && childValue < p3;

  const percentiles: Partial<Record<PercentileKey, number>> = {};
  for (const p of Z_PERCENTILES) {
    const v = row[p.key];
    if (typeof v === "number") percentiles[p.key] = v;
  }

  const childSource =
    typeof row.childSource === "string" ? row.childSource : null;
  const childOriginLabel =
    typeof row.childOriginLabel === "string" ? row.childOriginLabel : null;
  const childSourceDocumentId =
    typeof row.childSourceDocumentId === "string" ? row.childSourceDocumentId : null;
  const childObservedAt =
    typeof row.childObservedAt === "string" ? row.childObservedAt : null;
  const provenance =
    childValue !== null
      ? formatProvenance(
          { source: childSource, originLabel: childOriginLabel },
          (k, opts) => t(k, opts),
        )
      : null;

  // Precise calendar date: prefer the observation's own timestamp, otherwise
  // derive from DoB + age-in-months pivot so the tooltip still renders.
  const measuredAt =
    childObservedAt != null
      ? new Date(childObservedAt)
      : dateFromDobAndAgeMonths(dateOfBirth, effectiveLabel);
  const ageDate = formatAgeWithDate(effectiveLabel, measuredAt);

  function handleOpen() {
    onOpenDetails({
      ageMonths: effectiveLabel,
      unit,
      childValue,
      percentiles,
      childSource,
      childOriginLabel,
      childSourceDocumentId,
      childObservedAt,
    });
  }

  return (
    <div
      className="pointer-events-auto rounded-md border border-border bg-white/95 px-2.5 py-2 text-xs shadow-md"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="font-semibold text-foreground tabular-nums">
          {ageDate.age}
          <span className="ml-1 text-muted-foreground">({ageDate.date})</span>
        </div>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            handleOpen();
          }}
          className="-mr-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={t("history:somatogram.details.open", {
            defaultValue: "Show full percentile breakdown",
          })}
        >
          <Info className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
      {childValue !== null ? (
        <div
          className={
            "mt-1 text-sm font-semibold tabular-nums " +
            (belowP3 ? "text-red-700" : "text-[#1e3a8a]")
          }
        >
          {childValue.toFixed(1)} {unit}
        </div>
      ) : (
        <div className="mt-1 text-xs text-muted-foreground">
          {t("history:somatogram.chart.noChildValue", {
            defaultValue: "No measurement at this age",
          })}
        </div>
      )}
      {provenance ? (
        <div className="mt-1 inline-flex items-center gap-1 text-[10px] text-muted-foreground">
          <span aria-hidden>•</span>
          {provenance.isDocument ? (
            <FileText className="h-3 w-3" aria-hidden />
          ) : provenance.isDevice ? (
            <Activity className="h-3 w-3" aria-hidden />
          ) : null}
          <span className="truncate max-w-[180px]">{provenance.text}</span>
        </div>
      ) : null}
      {belowP3 ? (
        <div className="mt-1 inline-block rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700">
          {t("history:somatogram.chart.belowP3", { defaultValue: "Below P3" })}
        </div>
      ) : null}
    </div>
  );
}
