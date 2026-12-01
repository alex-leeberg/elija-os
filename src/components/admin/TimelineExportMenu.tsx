/**
 * Phase 6 — Combined export menu (CSV + PDF) for the Life Timeline.
 *
 * Final Sweep: converted from DropdownMenu to a Vaul Drawer for mobile-first UX.
 * No popovers anywhere in the timeline header.
 *
 * Surfaces three preset sources:
 *   - "Export selection" (only when multi-select has days)
 *   - "Current filter"    (only when a tag/condition is active)
 *   - "Last 30 days"      (always available baseline)
 *
 * Both jspdf and jspdf-autotable are pulled in lazily by the PDF builder, so
 * choosing CSV never loads the PDF code path.
 */
import { Download, FileText, Loader2, Table2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { exportTimelineCsvFn } from "@/server/timelineExport.functions";
import { exportTimelineMedicationsFn } from "@/server/timelineExportMedications.functions";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

// Defensive airbag — see history above bug from 2026-05-26.
const hasMedicationsExportFn =
  typeof exportTimelineMedicationsFn === "function";
const medicationsExportNoop = (async () => ({ medications: [] })) as unknown as typeof exportTimelineMedicationsFn;

import {
  deriveExportRange,
  exportTimelinePdf,
  type PdfDayRow,
} from "@/lib/exports/timelinePdf";

export type ExportMenuDay = PdfDayRow;

type Preset = {
  id: "selection" | "filter" | "last30";
  label: string;
  count: number;
  dayDates: string[];
  range: { fromDate: string; toDate: string };
};

type Props = {
  days: ExportMenuDay[];
  selectedDates: readonly string[];
  matchedDates: readonly string[];
  isFiltering: boolean;
  familyDisplayName: string;
  filterSummary?: string | null;
  /** Controlled mode — used when the trigger lives in the header dropdown. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Hides the built-in circular trigger button (headless mode). */
  hideTrigger?: boolean;
};

function last30Range(today: string): { fromDate: string; toDate: string } {
  const t = new Date(today);
  const from = new Date(t);
  from.setDate(from.getDate() - 29);
  return { fromDate: from.toISOString().slice(0, 10), toDate: today };
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function TimelineExportMenu({
  days,
  selectedDates,
  matchedDates,
  isFiltering,
  familyDisplayName,
  filterSummary,
  open: openProp,
  onOpenChange,
  hideTrigger = false,
}: Props) {
  const { t, i18n } = useTranslation(["history", "common"]);
  const exportFn = useServerFn(exportTimelineCsvFn);
  const exportMedsFn = useServerFn(
    hasMedicationsExportFn ? exportTimelineMedicationsFn : medicationsExportNoop,
  );
  const [busy, setBusy] = useState<null | string>(null);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = openProp ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  const today = days[0]?.dayDate ?? new Date().toISOString().slice(0, 10);

  const presets: Preset[] = useMemo(() => {
    const out: Preset[] = [];
    if (selectedDates.length > 0) {
      out.push({
        id: "selection",
        label: t("history:timeline.export.presetSelection", {
          defaultValue: "Export selection",
        }),
        count: selectedDates.length,
        dayDates: [...selectedDates],
        range: deriveExportRange(selectedDates, last30Range(today)),
      });
    }
    if (isFiltering) {
      const fallback = last30Range(today);
      out.push({
        id: "filter",
        label: t("history:timeline.export.presetFilter", {
          defaultValue: "Current filter",
        }),
        count: matchedDates.length,
        dayDates: [...matchedDates],
        range: deriveExportRange(matchedDates, fallback),
      });
    }
    const last30 = last30Range(today);
    out.push({
      id: "last30",
      label: t("history:timeline.export.presetLast30", {
        defaultValue: "Last 30 days",
      }),
      count: days.filter(
        (d) => d.dayDate >= last30.fromDate && d.dayDate <= last30.toDate,
      ).length,
      dayDates: [],
      range: last30,
    });
    return out;
  }, [selectedDates, isFiltering, matchedDates, days, today, t]);

  async function runCsv(preset: Preset) {
    const key = `csv:${preset.id}`;
    try {
      setBusy(key);
      const { data: sess } = await supabase.auth.getSession();
      const accessToken = sess.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      const result = await exportFn({
        data: {
          accessToken,
          fromDate: preset.range.fromDate,
          toDate: preset.range.toDate,
          dayDates: preset.dayDates.length > 0 ? preset.dayDates : undefined,
        },
      });
      const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
      downloadBlob(
        blob,
        `elija-timeline_${preset.range.fromDate}_to_${preset.range.toDate}.csv`,
      );
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "export-failed");
    } finally {
      setBusy(null);
    }
  }

  async function runPdf(preset: Preset) {
    const key = `pdf:${preset.id}`;
    try {
      setBusy(key);
      const inRange = (d: ExportMenuDay) =>
        d.dayDate >= preset.range.fromDate && d.dayDate <= preset.range.toDate;
      const selected =
        preset.dayDates.length > 0
          ? days.filter((d) => preset.dayDates.includes(d.dayDate))
          : days.filter(inRange);
      const sorted = [...selected].sort((a, b) =>
        a.dayDate < b.dayDate ? -1 : 1,
      );
      if (!hasMedicationsExportFn) {
        throw new Error("timeline-export-medications-unavailable");
      }
      const { data: sess } = await supabase.auth.getSession();
      const accessToken = sess.session?.access_token;
      if (!accessToken) throw new Error("admin-auth-required");
      const { medications } = await exportMedsFn({
        data: {
          accessToken,
          fromDate: preset.range.fromDate,
          toDate: preset.range.toDate,
          dayDates: preset.dayDates.length > 0 ? preset.dayDates : undefined,
        },
      });
      const { blob, filename } = await exportTimelinePdf({
        familyDisplayName,
        fromDate: preset.range.fromDate,
        toDate: preset.range.toDate,
        days: sorted,
        medications,
        filterSummary: preset.id === "selection" ? null : filterSummary ?? null,
        locale: i18n.language,
      });
      downloadBlob(blob, filename);
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "export-failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <DrawerTrigger asChild>
          <button
            type="button"
            aria-label={t("history:timeline.export.triggerAria", {
              defaultValue: "Export timeline data",
            })}
            title={t("history:timeline.export.triggerLabel", {
              defaultValue: "Export",
            })}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-border glass-slate text-foreground transition-colors hover:glass-slate"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
          </button>
        </DrawerTrigger>
      )}
      <DrawerContent className="max-h-[85vh]">
        <div className="mx-auto w-full max-w-xl">
          <DrawerHeader className="text-left">
            <DrawerTitle>
              {t("history:timeline.export.title", { defaultValue: "Export timeline" })}
            </DrawerTitle>
            <DrawerDescription>
              {t("history:timeline.export.description", {
                defaultValue: "Pick a source and format. Selection always wins over filter.",
              })}
            </DrawerDescription>
          </DrawerHeader>

          <div className="flex flex-col gap-3 px-4 pb-2">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="rounded-lg border border-border glass-slate p-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">
                    {preset.label}
                  </span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-sm tabular-nums text-foreground">
                    {preset.count}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-2"
                    disabled={busy !== null || preset.count === 0}
                    onClick={() => void runCsv(preset)}
                  >
                    {busy === `csv:${preset.id}` ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Table2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    {t("history:timeline.export.csv", { defaultValue: "CSV" })}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-2"
                    disabled={busy !== null || preset.count === 0}
                    onClick={() => void runPdf(preset)}
                  >
                    {busy === `pdf:${preset.id}` ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    )}
                    {t("history:timeline.export.pdf", {
                      defaultValue: "PDF (doctor-ready)",
                    })}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <DrawerFooter className="px-4 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("common:cancel", { defaultValue: "Cancel" })}
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
