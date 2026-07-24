/**
 * Vaul drawer surfacing the full P3..P97 breakdown for a single age sample.
 *
 * Apple-Health-style clinical comparison table:
 *  - Unified, descending-sorted list of all 9 KiGGS percentiles + the child row.
 *  - Standard percentile rows are minimalist (subtle borders, secondary subtext
 *    explaining the definition for high sensory clarity).
 *  - The child's row uses a red alert wash with TriangleAlert when below P3, or
 *    a neutral primary highlight otherwise. Bold label + value.
 *  - Motivational delta-to-next-official-percentile subtext:
 *      "Dir fehlen 400g bis zur P3-Linie. 97% der Kinder sind schwerer."
 *    Dynamically shifts target as the child climbs (P3 → P10 → P25 → …).
 */
import { Activity, FileText, TriangleAlert, Circle } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Z_PERCENTILES, type PercentileKey } from "@/lib/medical/kiggs/lms";
import { nextOfficialPercentileDelta } from "@/lib/medical/kiggs/nextPercentileDelta";
import { formatProvenance } from "@/lib/medical/provenanceLabel";
import {
  dateFromDobAndAgeMonths,
  formatAgeWithDate,
} from "@/lib/medical/formatAgeWithDate";
import { dispatchOpenDocument } from "@/components/admin/medical/MedicalDocumentDrawerProvider";

export type PercentileDetailsPayload = {
  ageMonths: number;
  unit: string;
  childValue: number | null;
  percentiles: Partial<Record<PercentileKey, number>>;
  /** Drives the motivational subtext adjective + i18n namespace. */
  metricKind?: "weight" | "height" | "hc";
  /** Phase 2 — provenance for the child's measurement at this age sample. */
  childSource?: string | null;
  childOriginLabel?: string | null;
  /** When the value came from a medical document, the FK so we can open it. */
  childSourceDocumentId?: string | null;
  /** ISO timestamp — used for the exact calendar date row. */
  childObservedAt?: string | null;
  /** Child's date of birth — used to derive an exact date when no
   *  observedAt is available on the snapped row. */
  dateOfBirth?: string | null;
};

type Row =
  | { kind: "ref"; key: PercentileKey; value: number }
  | { kind: "child"; value: number; belowP3: boolean };

export function PercentileDetailsDrawer({
  open,
  onOpenChange,
  payload,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  payload: PercentileDetailsPayload | null;
}) {
  const { t } = useTranslation("history");
  const p50 = payload?.percentiles.P50 ?? null;
  const p3 = payload?.percentiles.P3 ?? null;
  const metricKind: "weight" | "height" | "hc" = payload?.metricKind ?? "weight";

  const rows: Row[] = (() => {
    if (!payload) return [];
    const refs: Row[] = Z_PERCENTILES.flatMap((p) => {
      const v = payload.percentiles[p.key];
      return v === undefined ? [] : [{ kind: "ref" as const, key: p.key, value: v }];
    });
    const all: Row[] =
      payload.childValue !== null
        ? [
            ...refs,
            {
              kind: "child" as const,
              value: payload.childValue,
              belowP3: p3 !== null && payload.childValue < p3,
            },
          ]
        : refs;
    // Strict descending by value. Child sits naturally where its value falls.
    return all.sort((a, b) => b.value - a.value);
  })();

  function formatDelta(d: number, unit: string): string {
    // Weight: show grams when <1kg, kg otherwise. Others: 1 decimal.
    if (metricKind === "weight" && (unit === "kg" || unit === "")) {
      if (d < 1) return `${Math.round(d * 1000)} g`;
      return `${d.toFixed(2)} kg`;
    }
    return `${d.toFixed(1)} ${unit}`.trim();
  }

  const ageDate = payload
    ? formatAgeWithDate(
        payload.ageMonths,
        payload.childObservedAt
          ? new Date(payload.childObservedAt)
          : dateFromDobAndAgeMonths(payload.dateOfBirth ?? null, payload.ageMonths),
      )
    : null;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-base font-semibold">
            {t("history:somatogram.details.title", { defaultValue: "Percentile breakdown" })}
          </DrawerTitle>
          {payload && ageDate ? (
            <DrawerDescription className="text-xs tabular-nums">
              {ageDate.combined}
            </DrawerDescription>
          ) : null}
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-6">
          {payload ? (
            <ol className="flex flex-col divide-y divide-border/60 rounded-xl border border-border/60 bg-card">
              {rows.map((row, i) => {
                if (row.kind === "child") {
                  const critical = row.belowP3;
                  const label = critical
                    ? t("history:somatogram.details.childCritical", {
                        defaultValue: "Child (Critical < P3)",
                      })
                    : t("history:somatogram.details.childCurrent", {
                        defaultValue: "Child (Current)",
                      });
                  const vsP50 =
                    p50 !== null
                      ? `${row.value - p50 >= 0 ? "+" : ""}${(row.value - p50).toFixed(1)} vs P50`
                      : null;
                  const next = nextOfficialPercentileDelta(row.value, payload.percentiles);
                  const motivational = next
                    ? t(`history:somatogram.details.deltaToNext.${metricKind}`, {
                        defaultValue:
                          "Missing {{delta}} to the {{target}} line. {{pct}}% of children are heavier.",
                        delta: formatDelta(next.delta, payload.unit),
                        target: next.target,
                        pct: next.childrenAbovePct,
                      })
                    : t("history:somatogram.details.aboveP97", {
                        defaultValue: "Above P97 — top 3% for age.",
                      });
                  return (
                    <li
                      key={`child-${i}`}
                      className={
                        "flex items-start gap-3 px-3 py-3 " +
                        (critical
                          ? "bg-red-50 text-red-900"
                          : "bg-[#1e3a8a]/5 text-[#1e3a8a]")
                      }
                    >
                      {critical ? (
                        <TriangleAlert className="h-5 w-5 shrink-0 mt-0.5" aria-hidden />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 mt-1 fill-current" aria-hidden />
                      )}
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-sm font-bold leading-tight">{label}</span>
                        {vsP50 ? (
                          <span className="text-[11px] font-medium opacity-80">{vsP50}</span>
                        ) : null}
                        <span className="text-[11px] font-medium leading-snug opacity-90">
                          {motivational}
                        </span>
                        {(() => {
                          const prov = formatProvenance(
                            {
                              source: payload.childSource,
                              originLabel: payload.childOriginLabel,
                            },
                            (k, opts) => t(k, opts),
                          );
                          if (!prov) return null;
                          const docId = payload.childSourceDocumentId ?? null;
                          const icon = prov.isDocument ? (
                            <FileText className="h-3 w-3" aria-hidden />
                          ) : prov.isDevice ? (
                            <Activity className="h-3 w-3" aria-hidden />
                          ) : null;
                          if (docId && prov.isDocument) {
                            return (
                              <button
                                type="button"
                                onClick={() =>
                                  dispatchOpenDocument(docId, null, { readOnly: true })
                                }
                                className="mt-0.5 inline-flex items-center gap-1 self-start rounded-md bg-white/60 px-2 py-1 text-[11px] font-medium underline-offset-2 hover:bg-white hover:underline"
                                aria-label={t("history:somatogram.details.openSourceLetter", {
                                  defaultValue: "Open source letter",
                                })}
                              >
                                <span aria-hidden>•</span>
                                {icon}
                                <span className="truncate max-w-[180px]">{prov.text}</span>
                              </button>
                            );
                          }
                          return (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium opacity-80">
                              <span aria-hidden>•</span>
                              {icon}
                              <span className="truncate">{prov.text}</span>
                            </span>
                          );
                        })()}
                      </div>
                      <span className="text-base font-bold tabular-nums shrink-0">
                        {row.value.toFixed(1)} {payload.unit}
                      </span>
                    </li>
                  );
                }
                const subtext = t(`history:somatogram.details.subtext.${row.key}`, {
                  defaultValue: "",
                });
                return (
                  <li
                    key={row.key}
                    className="flex items-center gap-3 px-3 py-2.5 text-foreground"
                  >
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-medium tabular-nums leading-tight">
                        {row.key}
                      </span>
                      {subtext ? (
                        <span className="text-[11px] text-muted-foreground">{subtext}</span>
                      ) : null}
                    </div>
                    <span className="text-sm tabular-nums text-foreground/90">
                      {row.value.toFixed(1)} {payload.unit}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
