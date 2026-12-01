/**
 * Symptom-check report → PDF.
 *
 * Deterministic composition of the already-resolved report: no AI, no
 * re-ranking, no invented text. jsPDF is loaded via dynamic import so the
 * public report route stays light for readers who never export.
 */

export type ScienceReportPdfSection = {
  label: string;
  summary: string | null;
  because: string | null;
  evidence: { citation: string; quote: string | null }[];
};

export type ScienceReportPdfInput = {
  title: string;
  subtitle: string | null;
  selectedLabel: string;
  causesTitle: string;
  recommendationsTitle: string;
  causes: ScienceReportPdfSection[];
  recommendations: ScienceReportPdfSection[];
  disclaimer: string;
  sourceUrl: string;
};

/** Word-wrapped, page-breaking layout. Returns the generated file name. */
export async function exportScienceReportPdf(input: ScienceReportPdfInput): Promise<string> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  const marginX = 48;
  const width = doc.internal.pageSize.getWidth() - marginX * 2;
  const bottom = doc.internal.pageSize.getHeight() - 56;
  let y = 64;

  const flow = (text: string, size: number, style: "normal" | "bold" | "italic", gap = 8) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    for (const line of doc.splitTextToSize(text, width) as string[]) {
      if (y > bottom) {
        doc.addPage();
        y = 64;
      }
      doc.text(line, marginX, y);
      y += size * 1.35;
    }
    y += gap;
  };

  flow(input.title, 20, "bold", 4);
  if (input.subtitle) flow(input.subtitle, 11, "normal", 6);
  flow(input.selectedLabel, 11, "italic", 14);

  const block = (heading: string, sections: ScienceReportPdfSection[]) => {
    if (sections.length === 0) return;
    flow(heading, 14, "bold", 6);
    for (const section of sections) {
      flow(section.label, 12, "bold", 2);
      if (section.summary) flow(section.summary, 11, "normal", 2);
      if (section.because) flow(section.because, 10, "italic", 4);
      for (const item of section.evidence) {
        if (item.quote) flow(`“${item.quote}”`, 11, "italic", 2);
        flow(item.citation, 10, "normal", 4);
      }
      y += 6;
    }
  };

  block(input.causesTitle, input.causes);
  block(input.recommendationsTitle, input.recommendations);

  y += 10;
  flow(input.disclaimer, 9, "italic", 4);
  flow(input.sourceUrl, 9, "normal", 0);

  const fileName = "elija-symptom-check.pdf";
  doc.save(fileName);
  return fileName;
}
