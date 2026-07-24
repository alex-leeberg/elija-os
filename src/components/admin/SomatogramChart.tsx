/**
 * Phase 10 — "Fight the PEG" — SomatogramChart.
 *
 * Renders the KiGGS percentile bands (P3..P97) with the child's measurements
 * overlaid, mimicking the hospital printout (gray reference lines, dotted
 * dark-blue child line). Clinical emphasis: points falling below P3 are
 * highlighted in red and a faint red "critical zone" band is drawn below
 * the P3 curve.
 *
 * Mobile-safe gesture model: the chart is scroll-safe by default
 * (`touch-action: pan-y`). The user must explicitly enable "Zoom mode"
 * to engage pinch/pan/wheel zoom — this avoids the scroll trap the PO
 * reported on the 393px viewport.
 *
 * PDF export uses jspdf + svg2pdf.js with a landscape A4 page that is
 * fully translated from the active i18n locale.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { FileDown, RotateCcw } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  XAxis,
  YAxis,
} from "recharts";

import { useGesture } from "@use-gesture/react";
import jsPDF from "jspdf";
import { svg2pdf } from "svg2pdf.js";
import { useTranslation } from "react-i18next";

import {
  Z_PERCENTILES,
  ageInMonths,
  getKiggsTable,
  lmsForAge,
  lmsValue,
  sampleKiggsPercentiles,
  type KiggsSex,
  type PercentileKey,
} from "@/lib/medical/kiggs/lms";
import type { GrowthPoint } from "@/server/growthObservations.server";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
// Switch deprecated in this file — toolbar now uses icon-only IconToggle.
import { useIsMobile } from "@/hooks/use-mobile";
import { CompactTooltip } from "./somatogram/CompactTooltip";
import {
  PercentileDetailsDrawer,
  type PercentileDetailsPayload,
} from "./somatogram/PercentileDetailsDrawer";
import { SomatogramPresetBar } from "./somatogram/SomatogramPresetBar";
import {
  detectActivePreset,
  presetToDomainWithMarkers,
  type SomatogramPresetKey,
} from "@/lib/medical/kiggs/presetZoom";
import { now as berlinNow } from "@/lib/time/berlinNow";
import {
  buildSomatogramRows,
  type SomatogramRow,
} from "@/lib/medical/kiggs/somatogramRows";
import { nearestChildAgeMonths } from "@/lib/medical/kiggs/nearestChildPoint";
import { shouldSnap } from "@/lib/medical/kiggs/snapGate";

const PERC_COLOR = "#71717a"; // zinc-500
const CHILD_COLOR = "#1e3a8a"; // dark blue
const CRITICAL_COLOR = "#ef4444"; // red-500 — below P3
const PERC_KEYS: PercentileKey[] = Z_PERCENTILES.map((p) => p.key);

type Props = {
  metric: "weight" | "height";
  sex: KiggsSex;
  childName: string | null;
  dateOfBirth: string | null; // YYYY-MM-DD
  observations: GrowthPoint[];
  /** Controlled interaction mode — owned by the parent route so the
   *  Pan/Inspect toggle can live in the shared header instead of the chart
   *  body (PO: zero vertical real-estate cost on mobile). */
  interactionMode?: "pan" | "inspect";
  onInteractionModeChange?: (m: "pan" | "inspect") => void;
  /** Report point-to-point navigation state up to the parent so prev/next
   *  arrows can live in the top header bar alongside the mode toggle. */
  onNavStateChange?: (s: {
    canPrev: boolean;
    canNext: boolean;
    goPrev: () => void;
    goNext: () => void;
  }) => void;
  /** Pattern Recognition overlays — semi-transparent yellow vacation bands
   *  (school holidays) painted as Recharts <ReferenceArea>. Each entry is
   *  pre-converted to age-in-months so the chart axis can render directly. */
  vacationBands?: Array<{
    id: string;
    startAgeMonths: number;
    endAgeMonths: number;
    name: string;
  }>;
  /** Pattern Recognition overlays — vertical life-event lines (e.g. PEG
   *  surgery, school start). Clickable via a transparent <Scatter> proxy. */
  lifeEvents?: Array<{
    id: string;
    ageMonths: number;
    title: string;
    occurredOn: string;
  }>;
};

type Row = SomatogramRow;

function ymdToDate(ymd: string): Date {
  return new Date(`${ymd}T00:00:00Z`);
}

export function SomatogramChart({
  metric,
  sex,
  childName,
  dateOfBirth,
  observations,
  interactionMode: modeProp,
  onInteractionModeChange,
  onNavStateChange,
  vacationBands = [],
  lifeEvents = [],
}: Props) {

  const { t } = useTranslation("history");
  const dob = dateOfBirth ? ymdToDate(dateOfBirth) : null;
  const table = getKiggsTable(sex, metric);
  const unit = table.unit;

  // Compute child points in age-months space, including their P3 anchor so
  // we can flag "below P3" without recomputing the LMS twice.
  const childPoints = useMemo(() => {
    if (!dob)
      return [] as {
        ageMonths: number;
        value: number;
        p3: number;
        source: string | null;
        originLabel: string | null;
        sourceDocumentId: string | null;
        observedAt: string;
      }[];
    return observations
      .map((o) => {
        const m = ageInMonths(dob, new Date(o.observedAt));
        const { L, M, S } = lmsForAge(table, m);
        const p3 = lmsValue(L, M, S, -1.8808);
        return {
          ageMonths: m,
          value: o.value,
          p3,
          source: o.source ?? null,
          originLabel: o.originLabel ?? null,
          sourceDocumentId: o.sourceDocumentId ?? null,
          observedAt: o.observedAt,
        };
      })
      .filter((p) => Number.isFinite(p.ageMonths) && p.ageMonths >= 0)
      .sort((a, b) => a.ageMonths - b.ageMonths);
  }, [observations, dob, table]);

  // Full age window: 0 → max(child latest + 6mo, 60mo). Cap at 216 mo (18y).
  const fullDomain = useMemo<[number, number]>(() => {
    const latest =
      childPoints.length > 0
        ? Math.ceil(childPoints[childPoints.length - 1].ageMonths) + 6
        : 60;
    const hi = Math.min(216, Math.max(60, latest));
    return [0, hi];
  }, [childPoints]);

  const [zoom, setZoom] = useState<[number, number] | null>(null);
  const activeDomain = zoom ?? fullDomain;
  // Explicit two-mode interaction model (PO mandate). Defaults to "inspect"
  // so the first tap shows a tooltip on a real data point. Controllable from
  // the parent (header-mounted toggle).
  const [internalMode, setInternalMode] =
    useState<"pan" | "inspect">("inspect");
  const interactionMode = modeProp ?? internalMode;
  const setInteractionMode = (m: "pan" | "inspect") => {
    if (modeProp === undefined) setInternalMode(m);
    onInteractionModeChange?.(m);
  };
  const zoomMode = interactionMode === "pan";
  // (snap-clear on mode flip is handled by an effect below — keeps stale
  // ReferenceLine from lingering after switching to pan)



  const [presetMarkers, setPresetMarkers] = useState<[number, number] | null>(null);

  // Preset zoom: 1W / 1M / 1Q / 1Y / 3Y. Detects whether the current domain
  // still matches a preset (within ±1 day) so manual pan/pinch clears the pill.
  const activePreset = useMemo<SomatogramPresetKey | null>(
    () => (dob ? detectActivePreset(dob, zoom, berlinNow()) : null),
    [dob, zoom],
  );
  function applyPreset(key: SomatogramPresetKey) {
    if (!dob) return;
    const r = presetToDomainWithMarkers(dob, key, berlinNow());
    if (!r) return;
    // Clamp to fullDomain so we never exceed the chart's age window.
    const [floLo, fullHi] = fullDomain;
    setZoom([Math.max(floLo, r.domain[0]), Math.min(fullHi, r.domain[1])]);
    setPresetMarkers([
      Math.max(floLo, r.markers[0]),
      Math.min(fullHi, r.markers[1]),
    ]);
  }


  // Clear preset boundary markers when the user pans/pinches away from any preset.
  if (presetMarkers !== null && activePreset === null && zoom !== null) {
    // Defer to next tick to avoid setState during render.
    queueMicrotask(() => setPresetMarkers(null));
  }

  // CRITICAL: data domain vs. view domain are decoupled.
  // - `activeDomain` = currently visible X window (drives XAxis + Y bounds).
  // - We pass ALL child points (including those outside the view) so the
  //   `<Line dataKey="child">` draws continuously off the visible edges.
  //   Recharts clips overflow via `allowDataOverflow` on the XAxis.
  const { rows, yDomain } = useMemo(
    () =>
      buildSomatogramRows({
        table,
        fullDomain,
        viewDomain: activeDomain,
        childPoints,
      }),
    [table, fullDomain, activeDomain, childPoints],
  );

  // Rows now also carry the red-zone baseline (yDomain[0]) so Area renders
  // from P3 down to the bottom edge.
  const rowsWithZone = useMemo<(Row & { redZoneBase?: number })[]>(() => {
    const base = yDomain[0];
    return rows.map((r) => ({ ...r, redZoneBase: base }));
  }, [rows, yDomain]);

  // Gesture: pinch + drag pan, only when zoom mode is ON. This preserves
  // page scroll on mobile when the user hasn't asked to zoom.
  const containerRef = useRef<HTMLDivElement | null>(null);
  useGesture(
    {
      onWheel: ({ delta: [, dy], event }: { delta: [number, number]; event: Event }) => {
        if (!zoomMode) return;
        event.preventDefault?.();
        const [lo, hi] = activeDomain;
        const center = (lo + hi) / 2;
        const span = hi - lo;
        const factor = dy > 0 ? 1.1 : 0.9;
        setZoom(
          clampDomain(
            [center - (span * factor) / 2, center + (span * factor) / 2],
            fullDomain,
          ),
        );
      },
      onPinch: ({ offset: [scale] }: { offset: [number, number] }) => {
        if (!zoomMode) return;
        const [lo, hi] = activeDomain;
        const center = (lo + hi) / 2;
        const baseSpan = fullDomain[1] - fullDomain[0];
        const span = Math.max(6, baseSpan / Math.max(0.5, scale));
        setZoom(clampDomain([center - span / 2, center + span / 2], fullDomain));
      },
      onDrag: ({ delta: [dx], event }: { delta: [number, number]; event: Event }) => {
        if (!zoomMode || !containerRef.current) return;
        event.preventDefault?.();
        const width = containerRef.current.clientWidth || 1;
        const [lo, hi] = activeDomain;
        const span = hi - lo;
        const shift = (-dx / width) * span;
        setZoom(clampDomain([lo + shift, hi + shift], fullDomain));
      },
    },
    {
      target: containerRef,
      eventOptions: { passive: false },
      drag: { filterTaps: true },
      pinch: { scaleBounds: { min: 0.5, max: 8 } },
    },
  );

  const [useCurrentZoom, setUseCurrentZoom] = useState(false);
  const [exporting, setExporting] = useState(false);
  const isMobile = useIsMobile();
  const [detailsPayload, setDetailsPayload] = useState<PercentileDetailsPayload | null>(null);
  const [activeLifeEventId, setActiveLifeEventId] = useState<string | null>(null);

  // Pattern Recognition overlays — clip to the currently visible viewport so
  // we never paint >10 bands or lines at once. Both arrays are recomputed
  // only when the viewport or upstream data changes.
  const visibleVacationBands = useMemo(() => {
    const [lo, hi] = activeDomain;
    return vacationBands
      .filter((v) => v.endAgeMonths >= lo && v.startAgeMonths <= hi)
      .slice(0, 12);
  }, [vacationBands, activeDomain]);
  const visibleLifeEvents = useMemo(() => {
    const [lo, hi] = activeDomain;
    return lifeEvents.filter((e) => e.ageMonths >= lo && e.ageMonths <= hi);
  }, [lifeEvents, activeDomain]);
  const activeLifeEvent = useMemo(
    () => visibleLifeEvents.find((e) => e.id === activeLifeEventId) ?? null,
    [visibleLifeEvents, activeLifeEventId],
  );

  // Tooltip snapping — when the cursor hovers / taps the chart, snap to the
  // mathematically closest child observation (within 1/3 of the view span).
  // This bypasses Recharts' default "X-axis under cursor" behaviour which on
  // mobile almost always lands on a percentile-only row.
  const [snappedAgeMonths, setSnappedAgeMonths] = useState<number | null>(null);
  // Clear any lingering snap line the moment the mode flips to "pan".
  useEffect(() => {
    if (interactionMode === "pan") setSnappedAgeMonths(null);
  }, [interactionMode]);

  const snappedRow = useMemo(() => {
    if (snappedAgeMonths === null) return null;
    return (
      rowsWithZone.find(
        (r) => Math.abs(r.ageMonths - snappedAgeMonths) < 0.01,
      ) ?? null
    );
  }, [rowsWithZone, snappedAgeMonths]);

  function handleChartActivity(state: unknown) {
    if (!shouldSnap({ mode: interactionMode })) {
      setSnappedAgeMonths(null);
      return;
    }
    const s = state as { activeLabel?: number | string } | null;
    const al = s?.activeLabel;
    const cursorAge =
      typeof al === "number" ? al : typeof al === "string" ? Number(al) : NaN;
    if (!Number.isFinite(cursorAge)) {
      setSnappedAgeMonths(null);
      return;
    }
    const snap = nearestChildAgeMonths(childPoints, cursorAge, activeDomain);
    setSnappedAgeMonths(snap);
  }

  const navState = useMemo(() => {
    if (childPoints.length === 0) return { prev: null as number | null, next: null as number | null };
    const pivot = snappedAgeMonths ?? (activeDomain[0] + activeDomain[1]) / 2;
    let prev: number | null = null;
    let next: number | null = null;
    for (const p of childPoints) {
      if (p.ageMonths < pivot - 0.001) prev = p.ageMonths;
      if (next === null && p.ageMonths > pivot + 0.001) next = p.ageMonths;
    }
    return { prev, next };
  }, [activeDomain, childPoints, snappedAgeMonths]);

  function snapToAge(ageMonths: number | null) {
    if (ageMonths === null) return;
    setSnappedAgeMonths(ageMonths);
    const [lo, hi] = activeDomain;
    if (ageMonths >= lo && ageMonths <= hi) return;
    const span = hi - lo;
    const centered: [number, number] = [ageMonths - span / 2, ageMonths + span / 2];
    setZoom(clampDomain(centered, fullDomain));
    setPresetMarkers(null);
  }

  // Publish nav state up to the parent route so prev/next arrows can be
  // rendered in the shared TimelineShellHeader instead of consuming a row of
  // vertical space in the chart card body.
  useEffect(() => {
    if (!onNavStateChange) return;
    onNavStateChange({
      canPrev: navState.prev !== null && interactionMode === "inspect",
      canNext: navState.next !== null && interactionMode === "inspect",
      goPrev: () => snapToAge(navState.prev),
      goNext: () => snapToAge(navState.next),
    });
    // snapToAge is stable enough — re-publish whenever the pivot moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navState.prev, navState.next, interactionMode, onNavStateChange]);


  // i18n bundle reused by chart + PDF.
  const strings = useMemo(
    () => ({
      ageYears: t("history:somatogram.chart.ageYears", {
        defaultValue: "Alter (Jahre)",
      }),
      yLabel:
        metric === "weight"
          ? t("history:somatogram.chart.weightAxis", {
              defaultValue: "Gewicht (kg)",
            })
          : t("history:somatogram.chart.heightAxis", {
              defaultValue: "Größe (cm)",
            }),
      tooltipAgePrefix: t("history:somatogram.chart.tooltipAge", {
        defaultValue: "Alter",
      }),
      childLegend:
        t("history:somatogram.chart.childLegend", {
          defaultValue: "Elija",
        }),
      criticalLegend: t("history:somatogram.chart.criticalLegend", {
        defaultValue: "Unter P3",
      }),
      pdfTitle:
        metric === "weight"
          ? t("history:somatogram.pdf.titleWeight", {
              defaultValue: "Somatogramm — Gewicht (kg)",
            })
          : t("history:somatogram.pdf.titleHeight", {
              defaultValue: "Somatogramm — Größe (cm)",
            }),
      pdfDobLabel: t("history:somatogram.pdf.dobLabel", { defaultValue: "GebDatum" }),
      pdfDateLabel: t("history:somatogram.pdf.dateLabel", { defaultValue: "Stand" }),
      pdfReference: t("history:somatogram.pdf.reference", {
        defaultValue: "Referenz",
      }),
      pdfFileStem: t("history:somatogram.pdf.fileStem", {
        defaultValue: "Somatogramm",
      }),
      pdfUnknownChild: t("history:somatogram.pdf.unknownChild", {
        defaultValue: "Kind",
      }),
    }),
    [t, metric],
  );

  async function exportPdf() {
    setExporting(true);
    try {
      const domain = useCurrentZoom ? activeDomain : fullDomain;
      await renderSomatogramPdf({
        metric,
        unit,
        childName,
        dateOfBirth,
        observations: childPoints,
        domain,
        table,
        strings,
      });
    } catch (e) {
      console.error("[somatogram] PDF export failed", e);
    } finally {
      setExporting(false);
    }
  }

  const xTicks = useMemo(() => {
    const [lo, hi] = activeDomain;
    const ticks: number[] = [];
    const loY = Math.floor(lo / 12);
    const hiY = Math.ceil(hi / 12);
    for (let y = loY; y <= hiY; y++) ticks.push(y * 12);
    return ticks;
  }, [activeDomain]);

  return (
    <div className="flex flex-col gap-2">
      {/* Compact one-row chart toolbar (icon-only zoom / reset / export). */}
      <div className="flex flex-wrap items-center gap-2">
        {dob && (
          <SomatogramPresetBar active={activePreset} onSelect={applyPreset} />
        )}
        {/* Pan/Inspect toggle lives in the shared header (TimelineShellHeader)
            — see /admin/somatogram route. Removed from chart body to reclaim
            vertical real-estate on mobile (PO mandate). */}

        <IconBtn
          onClick={() => {
            setZoom(null);
            setPresetMarkers(null);
          }}
          disabled={!zoom}
          ariaLabel={t("history:somatogram.chart.resetZoom", {
            defaultValue: "Zoom zurücksetzen",
          })}
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </IconBtn>
        <IconBtn
          onClick={exportPdf}
          disabled={exporting}
          ariaLabel={t("history:somatogram.chart.exportPdf", {
            defaultValue: "PDF exportieren",
          })}
          primary
        >
          <FileDown className="h-4 w-4" aria-hidden="true" />
        </IconBtn>
        <label className="ml-auto flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Checkbox
            checked={useCurrentZoom}
            onCheckedChange={(v) => setUseCurrentZoom(v === true)}
          />
          {t("history:somatogram.chart.useCurrentZoom", {
            defaultValue: "Aktuellen Zoom verwenden",
          })}
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10px] leading-tight text-muted-foreground/80">
        <span>
          {t("history:somatogram.chart.ageRange", { defaultValue: "Alter" })}
          : {(activeDomain[0] / 12).toFixed(1)}y –{" "}
          {(activeDomain[1] / 12).toFixed(1)}y
        </span>
        <span>
          {interactionMode === "pan"
            ? t("history:somatogram.chart.modePanHint", {
                defaultValue: "Pinch / drag to zoom — tooltip hidden",
              })
            : t("history:somatogram.chart.modeInspectHint", {
                defaultValue: "Tap a point to inspect — pinch disabled",
              })}
        </span>
      </div>

      {/* Prev/Next navigation arrows live in the shared TimelineShellHeader
          (see /admin/somatogram route) — published via onNavStateChange. */}


      <div
        ref={containerRef}
        className="relative w-full select-none rounded-lg border border-border bg-white p-1 sm:p-2"
        style={{
          height: isMobile ? 420 : 520,
          touchAction: zoomMode ? "none" : "pan-y",
        }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={rowsWithZone}
            margin={
              isMobile
                ? { top: 8, right: 4, bottom: 24, left: 0 }
                : { top: 16, right: 56, bottom: 32, left: 56 }
            }
            onMouseMove={handleChartActivity}
            onClick={handleChartActivity}
            onMouseLeave={() => setSnappedAgeMonths(null)}
          >
            <CartesianGrid stroke="#e5e7eb" strokeDasharray="1 3" />
            <XAxis
              type="number"
              dataKey="ageMonths"
              domain={activeDomain}
              ticks={xTicks}
              tickFormatter={(m: number) => `${Math.round(m / 12)}`}
              stroke="#3f3f46"
              tick={{ fill: "#3f3f46", fontSize: isMobile ? 10 : 11 }}
              label={
                isMobile
                  ? undefined
                  : {
                      value: strings.ageYears,
                      position: "insideBottom",
                      offset: -8,
                      fill: "#3f3f46",
                      fontSize: 11,
                    }
              }
              allowDataOverflow
            />
            <YAxis
              yAxisId="left"
              domain={yDomain}
              width={isMobile ? 32 : 60}
              stroke="#3f3f46"
              tick={{ fill: "#3f3f46", fontSize: isMobile ? 10 : 11 }}
              tickFormatter={(v: number) => v.toFixed(1)}
              label={
                isMobile
                  ? undefined
                  : {
                      value: strings.yLabel,
                      angle: -90,
                      position: "insideLeft",
                      fill: "#3f3f46",
                      fontSize: 11,
                    }
              }
              allowDataOverflow
            />
            {!isMobile ? (
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={yDomain}
                stroke="#3f3f46"
                tick={{ fill: "#3f3f46", fontSize: 11 }}
                tickFormatter={(v: number) => v.toFixed(1)}
                allowDataOverflow
              />
            ) : null}
            {/* Recharts <Tooltip> intentionally removed — the absolute
                programmatic <CompactTooltip> overlay below is the single
                source of truth for inspect-mode tooltips, so taps and arrow
                navigation render exactly one tooltip (no double render). */}

            {/* Snap crosshair — controlled ReferenceLine drawn at the exact
                age of the nearest child observation, so the tooltip + line
                lock together on mobile taps. */}
            {interactionMode === "inspect" && snappedAgeMonths !== null ? (
              <ReferenceLine
                x={snappedAgeMonths}
                yAxisId="left"
                stroke={CHILD_COLOR}
                strokeWidth={1.2}
                strokeDasharray="3 3"
                isFront
              />
            ) : null}
            {/* Preset boundary markers — render BEHIND data when a preset is
                active, so the user sees the exact selected window inside the
                padded context view. */}
            {presetMarkers
              ? presetMarkers.map((m, i) => (
                  <ReferenceLine
                    key={`preset-marker-${i}`}
                    x={m}
                    yAxisId="left"
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                    strokeWidth={1}
                    isFront={false}
                  />
                ))
              : null}
            {/* Pattern Recognition — vacation bands. Painted behind the
                percentile curves with a semi-transparent yellow wash, so the
                clinical data stays the primary visual layer. */}
            {visibleVacationBands.map((v) => (
              <ReferenceArea
                key={`vac-${v.id}`}
                x1={v.startAgeMonths}
                x2={v.endAgeMonths}
                yAxisId="left"
                fill="#facc15"
                fillOpacity={0.14}
                stroke="none"
                ifOverflow="hidden"
              />
            ))}
            {/* Pattern Recognition — life event vertical markers. */}
            {visibleLifeEvents.map((e) => (
              <ReferenceLine
                key={`evt-${e.id}`}
                x={e.ageMonths}
                yAxisId="left"
                stroke="#7c3aed"
                strokeWidth={2}
                ifOverflow="hidden"
                isFront
              />
            ))}
            {/* Critical zone shading: from P3 line down to bottom of plot. */}
            <Area
              yAxisId="left"
              type="monotone"
              dataKey="P3"
              baseValue={yDomain[0]}
              stroke="none"
              fill={CRITICAL_COLOR}
              fillOpacity={0.08}
              isAnimationActive={false}
              activeDot={false}
              connectNulls
            />
            {PERC_KEYS.map((k) => (
              <Line
                key={k}
                yAxisId="left"
                type="monotone"
                dataKey={k}
                stroke={k === "P3" ? "#b91c1c" : PERC_COLOR}
                strokeWidth={k === "P50" ? 1.1 : k === "P3" ? 1 : 0.8}
                dot={false}
                isAnimationActive={false}
                connectNulls
              />
            ))}
            <Line
              yAxisId="left"
              type="monotone"
              dataKey="child"
              stroke={CHILD_COLOR}
              strokeWidth={2.4}
              strokeDasharray="6 3"
              dot={{ r: 4, fill: CHILD_COLOR, stroke: CHILD_COLOR }}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
              connectNulls
            />
            {/* Red dots overlay for measurements below P3. */}
            <Scatter
              yAxisId="left"
              dataKey="childRed"
              fill={CRITICAL_COLOR}
              stroke={CRITICAL_COLOR}
              shape="circle"
              isAnimationActive={false}
            />
            {/* Transparent click targets for life-event vertical lines —
                ReferenceLine itself has no iOS tap target. */}
            {visibleLifeEvents.length > 0 ? (
              <Scatter
                yAxisId="left"
                data={visibleLifeEvents.map((e) => ({
                  ageMonths: e.ageMonths,
                  __evtY: yDomain[1],
                  __evtId: e.id,
                }))}
                dataKey="__evtY"
                fill="#7c3aed"
                fillOpacity={0.001}
                stroke="#7c3aed"
                strokeOpacity={0.001}
                shape={(props: unknown) => {
                  const p = props as { cx?: number; cy?: number; payload?: { __evtId?: string } };
                  if (typeof p.cx !== "number" || typeof p.cy !== "number") {
                    return <g />;
                  }
                  const id = p.payload?.__evtId ?? "";
                  return (
                    <circle
                      cx={p.cx}
                      cy={p.cy}
                      r={14}
                      fill="#7c3aed"
                      fillOpacity={0.001}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setActiveLifeEventId(id);
                      }}
                      style={{ cursor: "pointer" }}
                    />
                  );
                }}
                isAnimationActive={false}
              />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
        {/* Programmatic tooltip overlay — guarantees the snapped point's
            data is visible after arrow-key paging (no hover/touch event). */}
        {interactionMode === "inspect" && snappedRow && snappedAgeMonths !== null ? (
          <div className="pointer-events-auto absolute left-1/2 top-2 z-10 -translate-x-1/2">
            <CompactTooltip
              active
              unit={unit}
              dateOfBirth={dateOfBirth}
              onOpenDetails={(p) =>
                setDetailsPayload({ ...p, metricKind: metric, dateOfBirth })
              }
              rowOverride={snappedRow as never}
              ageMonthsOverride={snappedAgeMonths}
            />
          </div>
        ) : null}
        {activeLifeEvent ? (
          <div className="pointer-events-auto absolute left-1/2 top-2 z-20 -translate-x-1/2 rounded-md border border-border bg-white/95 px-3 py-2 text-xs shadow-md">
            <div className="flex items-start gap-2">
              <div className="flex flex-col">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7c3aed]">
                  {t("history:somatogram.patterns.lifeEvent", {
                    defaultValue: "Life event",
                  })}
                </span>
                <span className="text-sm font-semibold text-foreground">
                  {activeLifeEvent.title}
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {formatDdMmYyyy(activeLifeEvent.occurredOn)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveLifeEventId(null)}
                className="ml-2 -mr-1 -mt-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label={t("history:close", { defaultValue: "Close" })}
              >
                ×
              </button>
            </div>
          </div>
        ) : null}
        {!isMobile ? (
          <div className="pointer-events-none absolute right-3 top-3 rounded border border-border bg-white/90 px-2 py-1 text-[10px] leading-tight text-zinc-600">
            P3 · P5 · P10 · P25 · P50 · P75 · P90 · P95 · P97
            <br />
            <span className="font-semibold text-[#1e3a8a]">— · — {strings.childLegend}</span>
            <span className="mx-1 text-zinc-400">·</span>
            <span className="font-semibold text-[#ef4444]">● {strings.criticalLegend}</span>
          </div>
        ) : null}
      </div>


      <PercentileDetailsDrawer
        open={detailsPayload !== null}
        onOpenChange={(o) => {
          if (!o) setDetailsPayload(null);
        }}
        payload={detailsPayload}
      />
    </div>
  );
}

function formatDdMmYyyy(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  if (!y || !m || !d) return ymd;
  return `${d}.${m}.${y}`;
}

function clampDomain(
  [lo, hi]: [number, number],
  [floor, ceil]: [number, number],
): [number, number] {
  let a = lo;
  let b = hi;
  if (b - a < 6) {
    const c = (a + b) / 2;
    a = c - 3;
    b = c + 3;
  }
  if (a < floor) {
    b += floor - a;
    a = floor;
  }
  if (b > ceil) {
    a -= b - ceil;
    b = ceil;
  }
  return [Math.max(floor, a), Math.min(ceil, b)];
}

function IconBtn({
  onClick,
  disabled,
  ariaLabel,
  children,
  primary = false,
}: {
  onClick: () => void;
  disabled?: boolean;
  ariaLabel: string;
  children: React.ReactNode;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={
        "flex h-9 w-9 items-center justify-center rounded-full border transition-colors disabled:opacity-40 disabled:pointer-events-none " +
        (primary
          ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
          : "border-border bg-card text-foreground hover:bg-muted/40")
      }
    >
      {children}
    </button>
  );
}



// ---------------------------------------------------------------------------
// PDF export (jspdf + svg2pdf.js).
// ---------------------------------------------------------------------------

type PdfStrings = {
  ageYears: string;
  yLabel: string;
  tooltipAgePrefix: string;
  childLegend: string;
  criticalLegend: string;
  pdfTitle: string;
  pdfDobLabel: string;
  pdfDateLabel: string;
  pdfReference: string;
  pdfFileStem: string;
  pdfUnknownChild: string;
};

async function renderSomatogramPdf(params: {
  metric: "weight" | "height";
  unit: string;
  childName: string | null;
  dateOfBirth: string | null;
  observations: { ageMonths: number; value: number; p3: number }[];
  domain: [number, number];
  table: ReturnType<typeof getKiggsTable>;
  strings: PdfStrings;
}) {
  const {
    metric,
    unit,
    childName,
    dateOfBirth,
    observations,
    domain,
    table,
    strings,
  } = params;

  const WIDTH = 1123;
  const HEIGHT = 794;
  const margin = { top: 96, right: 96, bottom: 96, left: 110 };

  const [xLo, xHi] = domain;
  const step = (xHi - xLo) / 240;
  const samples = sampleKiggsPercentiles(table, xLo, xHi, Math.max(0.5, step * 12));

  let yLo = Infinity;
  let yHi = -Infinity;
  for (const s of samples) {
    yLo = Math.min(yLo, s.values.P3);
    yHi = Math.max(yHi, s.values.P97);
  }
  for (const o of observations) {
    if (o.ageMonths < xLo || o.ageMonths > xHi) continue;
    yLo = Math.min(yLo, o.value);
    yHi = Math.max(yHi, o.value);
  }
  if (!Number.isFinite(yLo)) yLo = 0;
  if (!Number.isFinite(yHi)) yHi = 1;
  const pad = (yHi - yLo) * 0.06 || 1;
  yLo = Math.max(0, yLo - pad);
  yHi = yHi + pad;

  const plotW = WIDTH - margin.left - margin.right;
  const plotH = HEIGHT - margin.top - margin.bottom;
  const xScale = (m: number) => margin.left + ((m - xLo) / (xHi - xLo)) * plotW;
  const yScale = (v: number) =>
    margin.top + plotH - ((v - yLo) / (yHi - yLo)) * plotH;

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("xmlns", svgNS);
  svg.setAttribute("width", String(WIDTH));
  svg.setAttribute("height", String(HEIGHT));
  svg.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
  svg.style.fontFamily = "Helvetica, Arial, sans-serif";

  const bg = document.createElementNS(svgNS, "rect");
  bg.setAttribute("x", "0");
  bg.setAttribute("y", "0");
  bg.setAttribute("width", String(WIDTH));
  bg.setAttribute("height", String(HEIGHT));
  bg.setAttribute("fill", "#ffffff");
  svg.appendChild(bg);

  const today = new Date().toISOString().slice(0, 10);
  const headerLines = [
    strings.pdfTitle,
    `${childName ?? strings.pdfUnknownChild}${
      dateOfBirth ? ` · ${strings.pdfDobLabel} ${dateOfBirth}` : ""
    } · ${strings.pdfDateLabel} ${today}`,
    `${strings.pdfReference}: ${table.source}`,
  ];
  headerLines.forEach((line, i) => {
    const txt = document.createElementNS(svgNS, "text");
    txt.setAttribute("x", String(margin.left));
    txt.setAttribute("y", String(28 + i * 18));
    txt.setAttribute("fill", "#18181b");
    txt.setAttribute("font-size", i === 0 ? "18" : "12");
    txt.setAttribute("font-weight", i === 0 ? "600" : "400");
    txt.textContent = line;
    svg.appendChild(txt);
  });

  // Critical zone (below P3) — faint red wash
  if (samples.length > 1) {
    let d = `M${xScale(samples[0].ageMonths).toFixed(1)} ${yScale(samples[0].values.P3).toFixed(1)} `;
    for (let i = 1; i < samples.length; i++) {
      d += `L${xScale(samples[i].ageMonths).toFixed(1)} ${yScale(samples[i].values.P3).toFixed(1)} `;
    }
    d += `L${xScale(samples[samples.length - 1].ageMonths).toFixed(1)} ${yScale(yLo).toFixed(1)} `;
    d += `L${xScale(samples[0].ageMonths).toFixed(1)} ${yScale(yLo).toFixed(1)} Z`;
    const zone = document.createElementNS(svgNS, "path");
    zone.setAttribute("d", d.trim());
    zone.setAttribute("fill", "#ef4444");
    zone.setAttribute("fill-opacity", "0.08");
    zone.setAttribute("stroke", "none");
    svg.appendChild(zone);
  }

  const border = document.createElementNS(svgNS, "rect");
  border.setAttribute("x", String(margin.left));
  border.setAttribute("y", String(margin.top));
  border.setAttribute("width", String(plotW));
  border.setAttribute("height", String(plotH));
  border.setAttribute("fill", "none");
  border.setAttribute("stroke", "#a1a1aa");
  border.setAttribute("stroke-width", "0.6");
  svg.appendChild(border);

  const loY = Math.floor(xLo / 12);
  const hiY = Math.ceil(xHi / 12);
  for (let y = loY; y <= hiY; y++) {
    const m = y * 12;
    if (m < xLo || m > xHi) continue;
    const x = xScale(m);
    const ln = document.createElementNS(svgNS, "line");
    ln.setAttribute("x1", String(x));
    ln.setAttribute("x2", String(x));
    ln.setAttribute("y1", String(margin.top));
    ln.setAttribute("y2", String(margin.top + plotH));
    ln.setAttribute("stroke", "#e4e4e7");
    ln.setAttribute("stroke-width", "0.5");
    svg.appendChild(ln);
    const lbl = document.createElementNS(svgNS, "text");
    lbl.setAttribute("x", String(x));
    lbl.setAttribute("y", String(margin.top + plotH + 18));
    lbl.setAttribute("fill", "#3f3f46");
    lbl.setAttribute("font-size", "11");
    lbl.setAttribute("text-anchor", "middle");
    lbl.textContent = String(y);
    svg.appendChild(lbl);
  }
  for (let i = 0; i <= 5; i++) {
    const v = yLo + ((yHi - yLo) * i) / 5;
    const y = yScale(v);
    const ln = document.createElementNS(svgNS, "line");
    ln.setAttribute("x1", String(margin.left));
    ln.setAttribute("x2", String(margin.left + plotW));
    ln.setAttribute("y1", String(y));
    ln.setAttribute("y2", String(y));
    ln.setAttribute("stroke", "#e4e4e7");
    ln.setAttribute("stroke-width", "0.5");
    svg.appendChild(ln);
    for (const xPos of [margin.left - 8, margin.left + plotW + 8] as const) {
      const lbl = document.createElementNS(svgNS, "text");
      lbl.setAttribute("x", String(xPos));
      lbl.setAttribute("y", String(y + 4));
      lbl.setAttribute("fill", "#3f3f46");
      lbl.setAttribute("font-size", "11");
      lbl.setAttribute(
        "text-anchor",
        xPos < margin.left ? "end" : "start",
      );
      lbl.textContent = v.toFixed(metric === "weight" ? 1 : 0);
      svg.appendChild(lbl);
    }
  }

  const xLab = document.createElementNS(svgNS, "text");
  xLab.setAttribute("x", String(margin.left + plotW / 2));
  xLab.setAttribute("y", String(HEIGHT - margin.bottom / 3));
  xLab.setAttribute("fill", "#18181b");
  xLab.setAttribute("font-size", "12");
  xLab.setAttribute("text-anchor", "middle");
  xLab.textContent = strings.ageYears;
  svg.appendChild(xLab);

  const yLab = document.createElementNS(svgNS, "text");
  yLab.setAttribute(
    "transform",
    `translate(${margin.left / 3}, ${margin.top + plotH / 2}) rotate(-90)`,
  );
  yLab.setAttribute("fill", "#18181b");
  yLab.setAttribute("font-size", "12");
  yLab.setAttribute("text-anchor", "middle");
  yLab.textContent = strings.yLabel;
  svg.appendChild(yLab);

  for (const key of PERC_KEYS) {
    let d = "";
    samples.forEach((s, i) => {
      const x = xScale(s.ageMonths);
      const y = yScale(s.values[key]);
      d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)} `;
    });
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", d.trim());
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", key === "P3" ? "#b91c1c" : PERC_COLOR);
    path.setAttribute("stroke-width", key === "P50" ? "0.9" : key === "P3" ? "0.8" : "0.6");
    svg.appendChild(path);
    const last = samples[samples.length - 1];
    if (last) {
      const lbl = document.createElementNS(svgNS, "text");
      lbl.setAttribute("x", String(xScale(last.ageMonths) + 4));
      lbl.setAttribute("y", String(yScale(last.values[key]) + 3));
      lbl.setAttribute("fill", key === "P3" ? "#b91c1c" : "#52525b");
      lbl.setAttribute("font-size", "9");
      lbl.textContent = key;
      svg.appendChild(lbl);
    }
  }

  const childInDomain = observations.filter(
    (o) => o.ageMonths >= xLo && o.ageMonths <= xHi,
  );
  if (childInDomain.length > 0) {
    let d = "";
    childInDomain.forEach((p, i) => {
      const x = xScale(p.ageMonths);
      const y = yScale(p.value);
      d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)} `;
    });
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", d.trim());
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", CHILD_COLOR);
    path.setAttribute("stroke-width", "1.8");
    path.setAttribute("stroke-dasharray", "6 3");
    svg.appendChild(path);
    for (const p of childInDomain) {
      const below = p.value < p.p3;
      const c = document.createElementNS(svgNS, "circle");
      c.setAttribute("cx", String(xScale(p.ageMonths)));
      c.setAttribute("cy", String(yScale(p.value)));
      c.setAttribute("r", below ? "4" : "3");
      c.setAttribute("fill", below ? CRITICAL_COLOR : CHILD_COLOR);
      c.setAttribute("stroke", below ? CRITICAL_COLOR : CHILD_COLOR);
      svg.appendChild(c);
    }
  }

  document.body.appendChild(svg);
  svg.style.position = "fixed";
  svg.style.left = "-99999px";
  svg.style.top = "0";

  try {
    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "pt",
      format: "a4",
    });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const scale = Math.min(pageW / WIDTH, pageH / HEIGHT);
    await svg2pdf(svg, pdf, {
      x: (pageW - WIDTH * scale) / 2,
      y: (pageH - HEIGHT * scale) / 2,
      width: WIDTH * scale,
      height: HEIGHT * scale,
    });
    const safeName = (childName ?? strings.pdfUnknownChild).replace(
      /[^a-zA-Z0-9_-]+/g,
      "_",
    );
    pdf.save(`${strings.pdfFileStem}_${safeName}_${metric}_${today}.pdf`);
  } finally {
    svg.remove();
  }
}
