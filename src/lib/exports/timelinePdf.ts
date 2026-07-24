/**
 * Phase 6 — Doctor-ready PDF export.
 *
 * Generates a single combined chronological PDF from a DayRow array using
 * jsPDF + jspdf-autotable. Both libs are loaded via dynamic import so the
 * main app bundle is unaffected.
 *
 * The exported document contains four sections, each a chronological table:
 *   - Vitals (mood, sleep, observations)
 *   - Logbook (logbook_count, dominant tags, summary)
 *   - Nutrition (nutrition_count, food-tagged dominant tags)
 *   - Medications (placeholder counts — extends naturally once dosing rows are
 *     denormalised onto day_index)
 *
 * Caller is expected to pass already-filtered + sorted DayRow data. No PII
 * beyond the family display name is included.
 */

export type PdfDayRow = {
  dayDate: string;
  moodAvg: number | null;
  sleepAvg: number | null;
  eventCount: number;
  logbookCount: number;
  nutritionCount: number;
  plannerCount: number;
  healthCount: number;
  hasClinic: boolean;
  hasMeltdown: boolean;
  hasDocument: boolean;
  dominantTags: string[];
  summary: string | null;
};

export type PdfMedicationRow = {
  dayDate: string;
  timeHHmm: string;
  label: string;
  dose: string;
};

export type TimelinePdfInput = {
  familyDisplayName: string;
  fromDate: string;
  toDate: string;
  days: PdfDayRow[];
  /** Ticket #1 — detailed medication administrations for the Medications section. */
  medications?: PdfMedicationRow[];
  filterSummary?: string | null;
  /** Locale label, only used for the "Generated at" timestamp formatting. */
  locale?: string;
};

export type TimelinePdfBlob = { blob: Blob; filename: string };

function fmtNum(v: number | null, digits = 1): string {
  if (v == null) return "—";
  return v.toFixed(digits);
}

function fmtDate(iso: string): string {
  return iso;
}

function nowStamp(locale: string): string {
  return new Date().toLocaleString(locale, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function exportTimelinePdf(
  input: TimelinePdfInput,
): Promise<TimelinePdfBlob> {
  const { default: JsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const locale = input.locale ?? "en-US";
  const doc = new JsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // --- Header ----------------------------------------------------------------
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(input.familyDisplayName, 40, 50);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(80);
  doc.text(`Range: ${input.fromDate} → ${input.toDate}`, 40, 68);
  doc.text(`Generated: ${nowStamp(locale)}`, 40, 82);
  if (input.filterSummary) {
    doc.text(`Filters: ${input.filterSummary}`, 40, 96);
  }
  doc.setDrawColor(200);
  doc.line(40, 104, pageWidth - 40, 104);
  doc.setTextColor(0);

  let cursorY = 120;

  function sectionTitle(label: string) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(label, 40, cursorY);
    cursorY += 8;
  }

  function renderTable(head: string[][], body: string[][]) {
    autoTable(doc, {
      head,
      body,
      startY: cursorY,
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [60, 90, 130], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 247, 250] },
      margin: { left: 40, right: 40 },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lastY = (doc as any).lastAutoTable?.finalY ?? cursorY;
    cursorY = lastY + 22;
  }

  // --- Vitals ----------------------------------------------------------------
  sectionTitle("Vitals");
  renderTable(
    [["Date", "Mood", "Sleep (h)", "Events", "Health obs.", "Clinic", "Meltdown"]],
    input.days.map((d) => [
      fmtDate(d.dayDate),
      fmtNum(d.moodAvg),
      fmtNum(d.sleepAvg),
      String(d.eventCount),
      String(d.healthCount),
      d.hasClinic ? "✓" : "",
      d.hasMeltdown ? "✓" : "",
    ]),
  );

  // --- Medications -----------------------------------------------------------
  // Ticket #1 — render the actual administrations (Date, Time, Drug, Dose)
  // fetched on-demand at export time rather than the day_index placeholder count.
  sectionTitle("Medications");
  const meds = input.medications ?? [];
  renderTable(
    [["Date", "Time", "Medication", "Dose"]],
    meds.length > 0
      ? meds.map((m) => [fmtDate(m.dayDate), m.timeHHmm, m.label, m.dose])
      : [["—", "—", "No medication administrations in range", "—"]],
  );

  // --- Logbook ---------------------------------------------------------------
  sectionTitle("Logbook");
  renderTable(
    [["Date", "Entries", "Dominant tags", "Summary"]],
    input.days
      .filter((d) => d.logbookCount > 0 || (d.summary && d.summary.length > 0))
      .map((d) => [
        fmtDate(d.dayDate),
        String(d.logbookCount),
        d.dominantTags.join(", "),
        d.summary ?? "",
      ]),
  );

  // --- Nutrition -------------------------------------------------------------
  sectionTitle("Nutrition");
  renderTable(
    [["Date", "Nutrition logs", "Dominant tags"]],
    input.days
      .filter((d) => d.nutritionCount > 0)
      .map((d) => [
        fmtDate(d.dayDate),
        String(d.nutritionCount),
        d.dominantTags.join(", "),
      ]),
  );

  const blob = doc.output("blob");
  const filename = `elija-timeline_${input.fromDate}_to_${input.toDate}.pdf`;
  return { blob, filename };
}

/**
 * Pure helper — derives the from/to range to display in the PDF header given
 * either an explicit selection or a fallback range. Exposed for testing.
 */
export function deriveExportRange(
  selectedDates: readonly string[],
  fallback: { fromDate: string; toDate: string },
): { fromDate: string; toDate: string } {
  if (selectedDates.length === 0) return fallback;
  const sorted = [...selectedDates].sort();
  return { fromDate: sorted[0], toDate: sorted[sorted.length - 1] };
}
