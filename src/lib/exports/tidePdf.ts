import { ENERGY_STEP_V2_GLYPH } from "@elija-os/core/energy/energyModelV2";
import { AFTER_BATTERY_EMOJI, AFTER_BATTERY_ORDER, START_FEEL_EMOJI, START_FEEL_ORDER } from "@elija-os/core/energy/twoAxisModel";

import heroAsset from "@/assets/gezeiten-model.jpeg.asset.json";
const logoUrl = "/elija-logo.png";
const regularFontUrl = "/pdfjs/standard_fonts/LiberationSans-Regular.ttf";
const boldFontUrl = "/pdfjs/standard_fonts/LiberationSans-Bold.ttf";
import { buildTideDocument, hasCompleteTideStudies, type TideDocument, type TideLocale } from "@/lib/energy/tideDocument";
import { TIDE_EXAMPLE_IMAGE } from "@/lib/energy/tideExampleVisual";
import { ENERGY_WAVE_VISUAL } from "@/lib/energy/waveVisual";
import type { ScienceStudyPayload } from "@/server/science.server";

const COLORS = {
  navy: [15, 37, 74] as const,
  cobalt: [32, 83, 166] as const,
  sky: [220, 239, 249] as const,
  paper: [247, 250, 252] as const,
  white: [255, 255, 255] as const,
  ink: [19, 40, 74] as const,
  muted: [75, 91, 116] as const,
  line: [205, 218, 232] as const,
  yellow: [250, 205, 52] as const,
  green: [31, 161, 119] as const,
  red: [211, 63, 73] as const,
};

const LEVEL_IMAGES = {
  charge2: ENERGY_WAVE_VISUAL.charge2.imageUrl,
  charge1: ENERGY_WAVE_VISUAL.charge1.imageUrl,
  neutral: ENERGY_WAVE_VISUAL.neutral.imageUrl,
  drain1: ENERGY_WAVE_VISUAL.drain1.imageUrl,
  drain2: ENERGY_WAVE_VISUAL.drain2.imageUrl,
} as const;

type RGB = readonly [number, number, number];
type PdfDoc = import("jspdf").jsPDF;

type ImageTreatment = {
  bottomFade?: RGB;
  roundedRatio?: number;
};

async function imageData(url: string, maxWidth = 1500, quality = 0.86, treatment: ImageTreatment = {}): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`pdf-image-unavailable:${url}`);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("pdf-canvas-unavailable");
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  if (treatment.roundedRatio) {
    const radius = Math.min(canvas.width, canvas.height) * treatment.roundedRatio;
    context.beginPath();
    context.roundRect(0, 0, canvas.width, canvas.height, radius);
    context.clip();
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (treatment.bottomFade) {
    const [red, green, blue] = treatment.bottomFade;
    const fade = context.createLinearGradient(0, canvas.height * 0.68, 0, canvas.height);
    fade.addColorStop(0, `rgba(${red}, ${green}, ${blue}, 0)`);
    fade.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 1)`);
    context.fillStyle = fade;
    context.fillRect(0, canvas.height * 0.64, canvas.width, canvas.height * 0.36);
  }
  context.restore();
  bitmap.close();
  return canvas.toDataURL(treatment.roundedRatio ? "image/png" : "image/jpeg", quality);
}

function pictogramData(value: string, size = 160): string {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("pdf-canvas-unavailable");
  context.clearRect(0, 0, size, size);
  const cx = size / 2; const cy = size / 2;
  context.lineCap = "round"; context.lineJoin = "round"; context.lineWidth = size * 0.055;
  const face = (fill: string, mouth: "smile" | "flat" | "frown") => {
    context.fillStyle = fill; context.beginPath(); context.arc(cx, cy, size * 0.38, 0, Math.PI * 2); context.fill();
    context.strokeStyle = "#13284a"; context.fillStyle = "#13284a";
    context.beginPath(); context.arc(cx - size * 0.13, cy - size * 0.09, size * 0.035, 0, Math.PI * 2); context.arc(cx + size * 0.13, cy - size * 0.09, size * 0.035, 0, Math.PI * 2); context.fill();
    context.beginPath();
    if (mouth === "smile") context.arc(cx, cy + size * 0.03, size * 0.17, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (mouth === "frown") context.arc(cx, cy + size * 0.22, size * 0.17, 1.15 * Math.PI, 1.85 * Math.PI);
    else { context.moveTo(cx - size * 0.15, cy + size * 0.15); context.lineTo(cx + size * 0.15, cy + size * 0.15); }
    context.stroke();
  };
  if (value === "🤩") { face("#ffd447", "smile"); context.fillStyle = "#1fa177"; context.font = `${size * 0.24}px sans-serif`; context.textAlign = "center"; context.fillText("★", cx - size * 0.13, cy - size * 0.02); context.fillText("★", cx + size * 0.13, cy - size * 0.02); }
  else if (value === "🙂") face("#ffd447", "smile");
  else if (value === "😐") face("#ffd447", "flat");
  else if (value === "😣") { face("#ffb54a", "frown"); context.strokeStyle = "#13284a"; context.beginPath(); context.moveTo(cx-size*.19,cy-size*.12); context.lineTo(cx-size*.07,cy-size*.04); context.moveTo(cx+size*.19,cy-size*.12); context.lineTo(cx+size*.07,cy-size*.04); context.stroke(); }
  else if (value === "💥") { context.fillStyle="#e84b55"; context.beginPath(); for(let i=0;i<16;i++){const a=i*Math.PI/8;const r=i%2?size*.25:size*.44;const x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;i?context.lineTo(x,y):context.moveTo(x,y)} context.closePath(); context.fill(); context.fillStyle="#ffd447"; context.beginPath(); context.arc(cx,cy,size*.2,0,Math.PI*2); context.fill(); }
  else if (value.includes("🔋") || value.includes("🪫")) { const count=value.length>2?2:1; for(let i=0;i<count;i++){const x=cx-size*.23+i*size*.25; context.strokeStyle="#13284a"; context.strokeRect(x-size*.1,cy-size*.24,size*.18,size*.48); context.fillStyle="#13284a"; context.fillRect(x-size*.035,cy-size*.29,size*.05,size*.05); context.fillStyle=value.includes("🪫")?"#e33f4d":"#1fa177"; const h=value.includes("🪫")?size*.1:size*.36; context.fillRect(x-size*.065,cy+size*.19-h,size*.11,h); } }
  else if (value === "⚪") { context.fillStyle="#f7fafc"; context.strokeStyle="#2053a6"; context.beginPath(); context.arc(cx,cy,size*.28,0,Math.PI*2); context.fill(); context.stroke(); }
  else if (value === "🌅") { context.strokeStyle="#2053a6"; context.beginPath(); context.moveTo(size*.15,size*.66); context.lineTo(size*.85,size*.66); context.stroke(); context.fillStyle="#facd34"; context.beginPath(); context.arc(cx,size*.63,size*.22,Math.PI,0); context.fill(); }
  else if (value === "➕➖") { context.fillStyle="#1fa177"; context.beginPath(); context.arc(size*.32,cy,size*.23,0,Math.PI*2); context.fill(); context.fillStyle="#e33f4d"; context.beginPath(); context.arc(size*.72,cy,size*.23,0,Math.PI*2); context.fill(); context.strokeStyle="#fff"; context.beginPath(); context.moveTo(size*.22,cy);context.lineTo(size*.42,cy);context.moveTo(size*.32,cy-size*.1);context.lineTo(size*.32,cy+size*.1);context.moveTo(size*.62,cy);context.lineTo(size*.82,cy);context.stroke(); }
  else if (value === "🌊") { context.strokeStyle="#2053a6"; for(let n=0;n<3;n++){context.beginPath(); for(let x=0;x<=size*.7;x+=4){const y=cy+(n-1)*size*.14+Math.sin(x/size*Math.PI*4)*size*.055; x?context.lineTo(size*.15+x,y):context.moveTo(size*.15+x,y)} context.stroke();} }
  else if (value === "🚪") { context.fillStyle="#facd34"; context.fillRect(size*.27,size*.12,size*.46,size*.76); context.strokeStyle="#13284a"; context.strokeRect(size*.27,size*.12,size*.46,size*.76); context.fillStyle="#13284a"; context.beginPath(); context.arc(size*.62,cy,size*.035,0,Math.PI*2);context.fill(); }
  return canvas.toDataURL("image/png");
}

const emojiAsset = (value: string) => ({ key: value, data: pictogramData(value) });

async function fontBase64(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`pdf-font-unavailable:${url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

const rgb = (doc: PdfDoc, color: RGB, mode: "text" | "fill" | "draw" = "text") => {
  if (mode === "fill") doc.setFillColor(...color);
  else if (mode === "draw") doc.setDrawColor(...color);
  else doc.setTextColor(...color);
};

export async function createTidePdf(locale: TideLocale, studies: ScienceStudyPayload[]): Promise<{ blob: Blob; fileName: string }> {
  const { jsPDF, hero, logo, regularFont, boldFont, levels } = await loadTidePdfAssets();
  const content = buildTideDocument(locale, studies);
  const curatedStudies = content.science.studies;
  if (!hasCompleteTideStudies(curatedStudies)) throw new Error("tide-pdf-studies-incomplete");
  const [studyImages, exampleImages] = await Promise.all([
    Promise.all(curatedStudies.map(async (study) => [study.slug, study.coverImageUrl ? await imageData(study.coverImageUrl, 420, 0.84, { roundedRatio: 0.12 }) : null] as const)),
    Promise.all(Object.entries(TIDE_EXAMPLE_IMAGE).map(async ([key, url]) => [key, await imageData(url, 420, 0.84, { roundedRatio: 0.16 })] as const)),
  ]);
  const emojis = Object.fromEntries([
    ...START_FEEL_ORDER.map((key) => emojiAsset(START_FEEL_EMOJI[key])),
    ...AFTER_BATTERY_ORDER.map((key) => emojiAsset(AFTER_BATTERY_EMOJI[key])),
    emojiAsset("🌅"), emojiAsset("➕➖"), emojiAsset("🌊"), emojiAsset("🚪"),
  ].map(({ key, data }) => [key, data]));
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true, putOnlyUsedFonts: true });
  doc.addFileToVFS("ElijaSans-Regular.ttf", regularFont);
  doc.addFont("ElijaSans-Regular.ttf", "ElijaSans", "normal");
  doc.addFileToVFS("ElijaSans-Bold.ttf", boldFont);
  doc.addFont("ElijaSans-Bold.ttf", "ElijaSans", "bold");
  doc.setProperties({ title: content.meta.title, subject: content.meta.subject, author: content.meta.author, creator: "Elija OS", keywords: "Elija OS, Tide Model, Gezeiten-Modell, energy, autism" });
  const writer = new TidePdfWriter(doc, content);

  writer.cover(hero, logo);
  writer.modelOverview();
  writer.afterglow();
  writer.levels(levels);
  writer.appLedger(emojis);
  writer.twoAxes(emojis, levels);
  writer.bookings(emojis);
  writer.comparison(Object.fromEntries(exampleImages));
  writer.sequence(Object.fromEntries(exampleImages));
  writer.science(Object.fromEntries(studyImages));
  writer.closing(hero, logo);
  writer.finish();

  return { blob: doc.output("blob"), fileName: content.meta.fileName };
}

type TidePdfAssets = {
  jsPDF: typeof import("jspdf")["jsPDF"];
  hero: string;
  logo: string;
  regularFont: string;
  boldFont: string;
  levels: Record<keyof typeof LEVEL_IMAGES, string>;
};

let tidePdfAssetsPromise: Promise<TidePdfAssets> | null = null;

function loadTidePdfAssets(): Promise<TidePdfAssets> {
  if (tidePdfAssetsPromise) return tidePdfAssetsPromise;
  tidePdfAssetsPromise = Promise.all([
    import("jspdf"),
    imageData(heroAsset.url, 1800, 0.92, { bottomFade: COLORS.navy }),
    imageData(logoUrl, 500, 0.95, { roundedRatio: 0.22 }),
    fontBase64(regularFontUrl),
    fontBase64(boldFontUrl),
    ...Object.values(LEVEL_IMAGES).map((url) => imageData(url, 900, 0.9, { roundedRatio: 0.12 })),
  ]).then(([module, hero, logo, regularFont, boldFont, ...levelData]) => ({
    jsPDF: module.jsPDF,
    hero,
    logo,
    regularFont,
    boldFont,
    levels: Object.fromEntries(Object.keys(LEVEL_IMAGES).map((key, index) => [key, levelData[index]])) as Record<keyof typeof LEVEL_IMAGES, string>,
  })).catch((error) => {
    tidePdfAssetsPromise = null;
    throw error;
  });
  return tidePdfAssetsPromise;
}

export function preloadTidePdf(): void {
  void loadTidePdfAssets().catch(() => undefined);
}

export async function downloadTidePdf(locale: TideLocale, studies: ScienceStudyPayload[]) {
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const { blob, fileName } = await createTidePdf(locale, studies);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return fileName;
}

class TidePdfWriter {
  private readonly width: number;
  private readonly height: number;
  private readonly margin = 48;
  private readonly contentWidth: number;
  private page = 0;
  private y = 72;

  constructor(private readonly doc: PdfDoc, private readonly c: TideDocument) {
    this.width = doc.internal.pageSize.getWidth();
    this.height = doc.internal.pageSize.getHeight();
    this.contentWidth = this.width - this.margin * 2;
  }

  private addPage(tint: RGB = COLORS.paper) {
    if (this.page > 0) this.doc.addPage();
    this.page += 1;
    rgb(this.doc, tint, "fill");
    this.doc.rect(0, 0, this.width, this.height, "F");
    this.y = 72;
  }

  private footer() {
    rgb(this.doc, COLORS.line, "draw");
    this.doc.setLineWidth(0.6);
    this.doc.line(this.margin, this.height - 37, this.width - this.margin, this.height - 37);
    this.doc.setFont("ElijaSans", "normal");
    this.doc.setFontSize(8);
    rgb(this.doc, COLORS.muted);
    this.doc.text("ELIJA OS", this.margin, this.height - 21);
    this.doc.text(new URL(this.c.meta.sourceRoot).hostname, this.width / 2, this.height - 21, { align: "center" });
    this.doc.text(String(this.page).padStart(2, "0"), this.width - this.margin, this.height - 21, { align: "right" });
    this.doc.link(this.margin + 150, this.height - 34, this.contentWidth - 300, 18, { url: this.c.meta.sourceUrl });
  }

  private eyebrow(text: string, color: RGB = COLORS.cobalt) {
    this.doc.setFont("ElijaSans", "bold");
    this.doc.setFontSize(8.5);
    rgb(this.doc, color);
    this.doc.text(text.toUpperCase(), this.margin, this.y);
    this.y += 34;
  }

  private heading(text: string, size = 27, width = this.contentWidth) {
    this.doc.setFont("ElijaSans", "bold");
    this.doc.setFontSize(size);
    rgb(this.doc, COLORS.ink);
    const lines = this.doc.splitTextToSize(text, width) as string[];
    this.doc.text(lines, this.margin, this.y);
    this.y += lines.length * size * 1.12 + 18;
  }

  private sectionHeader(eyebrow: string, title: string, body?: string, options?: { titleSize?: number; bodyWidth?: number; bodyGap?: number; eyebrowColor?: RGB }) {
    this.eyebrow(eyebrow, options?.eyebrowColor);
    this.heading(title, options?.titleSize ?? 27);
    if (body) this.paragraph(body, { width: options?.bodyWidth ?? 465, color: COLORS.ink, gap: options?.bodyGap ?? 22 });
  }

  private emoji(data: string, x: number, y: number, size: number) {
    this.doc.addImage(data, "PNG", x, y, size, size, undefined, "FAST");
  }

  private paragraph(text: string, options?: { width?: number; x?: number; size?: number; color?: RGB; gap?: number; bold?: boolean }) {
    const x = options?.x ?? this.margin;
    const width = options?.width ?? this.contentWidth;
    const size = options?.size ?? 10.5;
    this.doc.setFont("ElijaSans", options?.bold ? "bold" : "normal");
    this.doc.setFontSize(size);
    rgb(this.doc, options?.color ?? COLORS.muted);
    const lines = this.doc.splitTextToSize(text, width) as string[];
    this.doc.text(lines, x, this.y);
    this.y += lines.length * size * 1.42 + (options?.gap ?? 10);
    return lines.length;
  }

  private bullet(index: number, text: string, x = this.margin, width = this.contentWidth) {
    rgb(this.doc, COLORS.cobalt, "fill");
    this.doc.circle(x + 10, this.y + 2, 10, "F");
    this.doc.setFont("ElijaSans", "bold");
    this.doc.setFontSize(9);
    rgb(this.doc, COLORS.white);
    this.doc.text(String(index), x + 10, this.y + 5, { align: "center" });
    this.paragraph(text, { x: x + 30, width: width - 30, size: 10.2, color: COLORS.ink, gap: 13 });
  }

  /** Starts a fresh sky page (with the chapter eyebrow) when `height` would cross the footer. */
  private ensureSpace(height: number, eyebrow: string) {
    if (this.y + height <= this.height - 62) return;
    this.footer();
    this.addPage(COLORS.sky);
    this.eyebrow(eyebrow);
  }

  private card(x: number, y: number, width: number, height: number, fill: RGB = COLORS.white) {
    rgb(this.doc, fill, "fill");
    rgb(this.doc, COLORS.line, "draw");
    this.doc.roundedRect(x, y, width, height, 7, 7, "FD");
  }

  cover(hero: string, logo: string) {
    this.addPage(COLORS.navy);
    this.doc.addImage(hero, "JPEG", 0, 0, this.width, 360, undefined, "FAST");
    rgb(this.doc, COLORS.navy, "fill");
    this.doc.rect(0, 348, this.width, this.height - 348, "F");
    this.doc.addImage(logo, "PNG", this.margin, 372, 52, 52, undefined, "FAST");
    this.y = 468;
    this.eyebrow(this.c.hero.eyebrow, COLORS.yellow);
    this.y += 12;
    this.doc.setFont("ElijaSans", "bold");
    this.doc.setFontSize(39);
    rgb(this.doc, COLORS.white);
    this.doc.text(this.doc.splitTextToSize(this.c.hero.title, 485), this.margin, this.y);
    this.y += 94;
    this.paragraph(this.c.hero.lead, { size: 15, width: 430, color: COLORS.sky, gap: 0 });
    rgb(this.doc, COLORS.yellow, "fill");
    this.doc.roundedRect(this.margin, 710, 110, 5, 2, 2, "F");
    this.doc.setFontSize(9);
    rgb(this.doc, COLORS.sky);
    this.doc.text("ELIJA OS · 2026", this.margin, 744);
  }

  modelOverview() {
    this.addPage();
    this.sectionHeader(this.c.wave.eyebrow, this.c.wave.title, this.c.wave.body, { bodyWidth: 455, bodyGap: 26 });
    this.c.wave.beats.forEach((beat, index) => this.bullet(index + 1, beat));
    this.footer();

    this.addPage(COLORS.sky);
    this.sectionHeader(this.c.paradox.eyebrow, this.c.paradox.title, this.c.paradox.body, { titleSize: 25, bodyWidth: 455, bodyGap: 24 });
    this.c.paradox.rules.forEach((rule, index) => {
      const y = this.y;
      this.card(this.margin, y, this.contentWidth, 105, index % 2 === 0 ? COLORS.white : COLORS.paper);
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(21); rgb(this.doc, COLORS.cobalt);
      this.doc.text(String(index + 1).padStart(2, "0"), this.margin + 18, y + 34);
      this.y = y + 30;
      this.paragraph(rule, { x: this.margin + 72, width: this.contentWidth - 92, size: 10.5, color: COLORS.ink, gap: 0 });
      this.y = y + 116;
    });
    this.footer();
  }

  afterglow() {
    this.addPage(COLORS.sky);
    this.eyebrow(this.c.carry.eyebrow);
    this.heading(this.c.carry.title);
    this.paragraph(this.c.carry.body, { width: 455, color: COLORS.ink, gap: 24 });
    this.card(this.margin, this.y, this.contentWidth, 78, COLORS.navy);
    this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(16); rgb(this.doc, COLORS.white);
    this.doc.text(this.doc.splitTextToSize(this.c.carry.quote, this.contentWidth - 44), this.margin + 22, this.y + 31);
    this.y += 112;
    this.heading(this.c.carry.formulaTitle, 20);
    this.c.carry.formula.forEach((line, index) => this.bullet(index + 1, line));
    this.footer();
  }

  levels(images: Record<string, string>) {
    this.addPage();
    this.eyebrow(this.c.levels.eyebrow);
    this.heading(this.c.levels.title, 25);
    this.paragraph(this.c.levels.body, { width: 460, gap: 20 });
    this.c.levels.items.forEach((level, index) => {
      const rowY = this.y;
      this.card(this.margin, rowY, this.contentWidth, 91, COLORS.sky);
      rgb(this.doc, [0, 78, 139], "fill");
      this.doc.addImage(images[level.step], "PNG", this.margin + 12, rowY + 17, 94, 57, undefined, "FAST");
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(18); rgb(this.doc, COLORS.cobalt);
      this.doc.text(String(index + 1).padStart(2, "0"), this.margin + 122, rowY + 28);
      this.doc.setFontSize(12); rgb(this.doc, COLORS.ink);
      this.doc.text(`${level.glyph}  ${level.title}`, this.margin + 166, rowY + 27);
      this.doc.setFont("ElijaSans", "normal"); this.doc.setFontSize(9); rgb(this.doc, COLORS.muted);
      const lines = this.doc.splitTextToSize(level.body, 302) as string[];
      this.doc.text(lines, this.margin + 166, rowY + 48);
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(10); rgb(this.doc, level.delta < 0 ? COLORS.red : level.delta > 0 ? COLORS.green : COLORS.cobalt);
      this.doc.text(`${level.delta > 0 ? "+" : level.delta < 0 ? "−" : ""}${Math.abs(level.delta)} %`, this.width - this.margin - 14, rowY + 27, { align: "right" });
      this.y += 99;
    });
    this.footer();
  }

  appLedger(emojis: Record<string, string>) {
    this.addPage(COLORS.sky);
    this.sectionHeader(this.c.ledger.eyebrow, this.c.ledger.title, this.c.ledger.body, { bodyWidth: 470 });
    const gap = 10; const w = (this.contentWidth - gap * 2) / 3;
    this.c.ledger.principles.forEach((item, index) => {
      const x = this.margin + index * (w + gap);
      this.card(x, this.y, w, 144);
      const icon = index === 0 ? emojis["🌅"] : index === 1 ? emojis["➕➖"] : emojis["🌊"];
      if (icon) this.emoji(icon, x + 12, this.y + 12, 25);
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(11); rgb(this.doc, COLORS.ink);
      this.doc.text(this.doc.splitTextToSize(item.title, w - 28), x + 14, this.y + 54);
      this.doc.setFont("ElijaSans", "normal"); this.doc.setFontSize(8.5); rgb(this.doc, COLORS.muted);
      this.doc.text(this.doc.splitTextToSize(item.body, w - 28), x + 14, this.y + 86);
    });
    this.y += 174;
    this.heading(this.c.ledger.segmentsTitle, 18);
    this.paragraph(this.c.ledger.segmentsBody, { width: 430, gap: 18 });
    const startX = this.margin; const barY = this.y;
    for (let i = 0; i < 6; i += 1) {
      rgb(this.doc, i < 4 ? COLORS.green : COLORS.line, "fill");
      this.doc.roundedRect(startX + i * 79, barY, 68, 13, 6, 6, "F");
    }
    this.y += 35;
    this.paragraph(`${this.c.ledger.startCharge} %  →  ${this.c.ledger.endCharge} %   ·   ${this.c.ledger.morningPenalty} %`, { bold: true, color: COLORS.ink, gap: 20 });
    this.heading(this.c.ledger.labelsTitle, 18);
    this.paragraph(this.c.ledger.labelsBody, { width: 455, gap: 12 });
    this.doc.setFontSize(8); this.doc.setFont("ElijaSans", "bold"); rgb(this.doc, COLORS.cobalt);
    this.doc.text(this.c.ledger.basePer30.toUpperCase(), this.margin, this.y); this.y += 18;
    this.c.levels.items.forEach((level, index) => {
      const x = this.margin + index * 98;
      rgb(this.doc, level.delta < 0 ? COLORS.red : level.delta > 0 ? COLORS.green : COLORS.cobalt, "fill");
      this.doc.circle(x + 18, this.y + 18, 16, "F");
      this.doc.setFontSize(10); rgb(this.doc, COLORS.white); this.doc.text(level.glyph, x + 18, this.y + 22, { align: "center" });
      this.doc.setFontSize(8.5); rgb(this.doc, COLORS.ink); this.doc.text(`${level.delta > 0 ? "+" : level.delta < 0 ? "−" : ""}${Math.abs(level.delta)}%`, x + 18, this.y + 49, { align: "center" });
    });
    this.footer();
  }

  twoAxes(emojis: Record<string, string>, levels: Record<string, string>) {
    this.addPage();
    this.sectionHeader(this.c.twoAxis.eyebrow, this.c.twoAxis.title, this.c.twoAxis.body, { bodyWidth: 465 });
    const questions = [
      { title: this.c.twoAxis.startQuestion, values: this.c.twoAxis.feels },
      { title: this.c.twoAxis.batteryQuestion, values: this.c.twoAxis.batteries },
    ];
    questions.forEach((question, questionIndex) => {
      this.card(this.margin, this.y, this.contentWidth, 111, questionIndex === 0 ? COLORS.sky : COLORS.white);
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(11); rgb(this.doc, COLORS.ink);
      this.doc.text(`${questionIndex + 1} · ${question.title}`, this.margin + 16, this.y + 24);
      question.values.forEach((value, index) => {
        const x = this.margin + 16 + index * 96;
        const key = questionIndex === 0 ? START_FEEL_ORDER[index] : AFTER_BATTERY_ORDER[index];
        const symbol = key ? (questionIndex === 0 ? START_FEEL_EMOJI[key as keyof typeof START_FEEL_EMOJI] : AFTER_BATTERY_EMOJI[key as keyof typeof AFTER_BATTERY_EMOJI]) : null;
        if (symbol && emojis[symbol]) this.emoji(emojis[symbol], x + 24, this.y + 40, 25);
        this.doc.setFont("ElijaSans", "normal"); this.doc.setFontSize(7.8); rgb(this.doc, COLORS.muted);
        this.doc.text(this.doc.splitTextToSize(value, 75), x + 36, this.y + 82, { align: "center" });
      });
      this.y += 125;
    });
    this.paragraph(this.c.twoAxis.rule, { size: 11, color: COLORS.ink, bold: true, gap: 22 });
    this.eyebrow(this.c.twoAxis.exampleHeading);
    this.paragraph(this.c.twoAxis.exampleNote, { gap: 12 });
    this.c.twoAxis.examples.forEach((example, index) => {
      const x = this.margin + (index % 2) * (this.contentWidth / 2 + 5);
      const row = Math.floor(index / 2);
      const y = this.y + row * 72;
      const w = this.contentWidth / 2 - 5;
      this.card(x, y, w, 62, index % 2 === 0 ? COLORS.sky : COLORS.white);
      const source = [START_FEEL_EMOJI.loves, START_FEEL_EMOJI.meltdown, START_FEEL_EMOJI.resists, START_FEEL_EMOJI.loves][index];
      const battery = [AFTER_BATTERY_EMOJI.empty, AFTER_BATTERY_EMOJI.charged, AFTER_BATTERY_EMOJI.tired, AFTER_BATTERY_EMOJI.charged][index];
      if (source && emojis[source]) this.emoji(emojis[source], x + 10, y + 9, 19);
      if (battery && emojis[battery]) this.emoji(emojis[battery], x + 32, y + 9, 19);
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(10); rgb(this.doc, COLORS.ink); this.doc.text(example.title, x + 58, y + 20);
      this.doc.setFont("ElijaSans", "normal"); this.doc.setFontSize(8.2); rgb(this.doc, COLORS.muted); this.doc.text(this.doc.splitTextToSize(`${example.feel} → ${example.battery}`, w - 82), x + 58, y + 38);
      this.doc.addImage(levels[example.result.step], "PNG", x + w - 60, y + 31, 42, 23, undefined, "FAST");
      this.doc.setFont("ElijaSans", "bold"); rgb(this.doc, example.result.step.startsWith("drain") ? COLORS.red : COLORS.green); this.doc.text(ENERGY_STEP_V2_GLYPH[example.result.step], x + w - 15, y + 19, { align: "right" });
    });
    this.footer();
  }

  bookings(emojis: Record<string, string>) {
    this.addPage(COLORS.sky);
    this.eyebrow(this.c.booking.eyebrow);
    this.heading(this.c.booking.title);
    this.paragraph(this.c.booking.body, { width: 470, color: COLORS.ink, gap: 24 });
    const blocks = [
      { title: this.c.booking.transitionTitle, body: this.c.booking.transitionBody, lines: this.c.booking.transitionValues.map((value) => `${value} %`) },
      { title: this.c.booking.morningTitle, body: this.c.booking.morningBody, lines: this.c.booking.morningLines },
    ];
    blocks.forEach((block, index) => {
      this.card(this.margin, this.y, this.contentWidth, index === 0 ? 170 : 185, COLORS.white);
      const icon = index === 0 ? emojis["🚪"] : emojis["🌊"];
      if (icon) this.emoji(icon, this.margin + 16, this.y + 14, 28);
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(17); rgb(this.doc, COLORS.ink);
      this.doc.text(block.title, this.margin + 54, this.y + 35);
      this.doc.setFont("ElijaSans", "normal"); this.doc.setFontSize(9.5); rgb(this.doc, COLORS.muted);
      const bodyLines = this.doc.splitTextToSize(block.body, this.contentWidth - 32) as string[];
      this.doc.text(bodyLines, this.margin + 16, this.y + 66);
      let lineY = this.y + 66 + bodyLines.length * 13 + 10;
      block.lines.forEach((line) => {
        this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(9.5); rgb(this.doc, COLORS.ink);
        this.doc.text(line, this.margin + 24, lineY); lineY += 18;
      });
      this.y += index === 0 ? 187 : 202;
    });
    this.footer();
  }

  comparison(images: Record<string, string>) {
    this.addPage();
    this.eyebrow(this.c.example.eyebrow);
    this.heading(this.c.example.title);
    this.paragraph(this.c.example.body, { width: 470, color: COLORS.ink, gap: 20 });
    const chartX = this.margin + 34; const chartY = this.y + 8; const chartW = this.contentWidth - 55; const chartH = 170;
    rgb(this.doc, COLORS.white, "fill"); rgb(this.doc, COLORS.line, "draw"); this.doc.roundedRect(this.margin, this.y - 6, this.contentWidth, 223, 7, 7, "FD");
    for (let charge = 0; charge <= 100; charge += 20) {
      const yy = chartY + chartH - charge / 100 * chartH;
      rgb(this.doc, COLORS.line, "draw"); this.doc.line(chartX, yy, chartX + chartW, yy);
      this.doc.setFontSize(7); rgb(this.doc, COLORS.muted); this.doc.text(`${charge}%`, chartX - 8, yy + 2, { align: "right" });
    }
    this.c.example.variants.forEach((variant, variantIndex) => {
      const points = variant.chart;
      const color = variantIndex === 0 ? COLORS.red : COLORS.green;
      rgb(this.doc, color, "draw"); this.doc.setLineWidth(2.3);
      points.slice(1).forEach((point, index) => {
        const previous = points[index]; if (!previous) return;
        const px = chartX + ((previous.minutes - 600) / 150) * chartW;
        const py = chartY + chartH - previous.charge / 100 * chartH;
        const cx = chartX + ((point.minutes - 600) / 150) * chartW;
        const cy = chartY + chartH - point.charge / 100 * chartH;
        this.doc.line(px, py, cx, cy);
      });
      rgb(this.doc, color, "fill"); this.doc.circle(this.margin + 18 + variantIndex * 162, this.y + 202, 4, "F");
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(8.5); rgb(this.doc, COLORS.ink); this.doc.text(variant.short, this.margin + 28 + variantIndex * 162, this.y + 205);
    });
    this.y += 245;
    this.footer();
    this.addPage(COLORS.paper);
    this.sectionHeader(this.c.example.eyebrow, this.c.example.title, this.c.example.note, { titleSize: 22, bodyWidth: 470, bodyGap: 16 });
    this.c.example.variants.forEach((variant, variantIndex) => {
      this.eyebrow(variant.eyebrow, variantIndex === 0 ? COLORS.red : COLORS.green);
      this.heading(variant.title, 18);
      this.paragraph(variant.body, { width: 455, gap: 8 });
      variant.projection.points.forEach((point, index) => {
        const item = variant.items[index]; const row = variant.rows[index]; if (!item || !row) return;
        const image = images[point.id];
        if (image) this.doc.addImage(image, "PNG", this.margin, this.y - 10, 28, 28, undefined, "FAST");
        this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(8.7); rgb(this.doc, COLORS.ink);
        const itemTitle = this.c.example.itemLabels[point.id] ?? point.id;
        this.doc.text(`${String(10 + Math.floor(index / 2)).padStart(2, "0")}:${index % 2 === 0 ? "00" : "30"}  ·  ${itemTitle}`, this.margin + 38, this.y + 3);
        this.doc.text(`${point.delta > 0 ? "+" : "−"}${Math.abs(point.delta)}%  →  ${row.charge}%`, this.width - this.margin, this.y, { align: "right" });
        this.y += 34;
      });
      this.y += 12;
    });
    this.paragraph(this.c.example.boundary, { size: 8.5, color: COLORS.muted, gap: 0 });
    this.footer();
  }

  /** The order rule: same four activities, two orders, one tipping line. */
  sequence(images: Record<string, string>) {
    const seq = this.c.sequence;
    const tone = (tips: boolean): RGB => (tips ? COLORS.red : COLORS.green);
    this.addPage();
    this.sectionHeader(seq.eyebrow, seq.title, seq.body, { titleSize: 24, bodyWidth: 470, bodyGap: 18 });
    this.card(this.margin, this.y, this.contentWidth, 54, COLORS.navy);
    this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(17); rgb(this.doc, COLORS.yellow);
    this.doc.text(seq.quote, this.margin + 22, this.y + 33);
    this.y += 74;

    const boxY = this.y;
    const chartX = this.margin + 40; const chartW = this.contentWidth - 62; const chartY = boxY + 34; const chartH = 170;
    this.card(this.margin, boxY, this.contentWidth, 246, COLORS.white);
    const py = (charge: number) => chartY + chartH - (charge / 100) * chartH;
    const px = (index: number) => chartX + (index / 4) * chartW;
    seq.variants.forEach((variant, index) => {
      const lx = this.margin + 16 + index * 120;
      rgb(this.doc, tone(variant.tips), "fill"); this.doc.circle(lx + 4, boxY + 17, 4, "F");
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(8.5); rgb(this.doc, COLORS.ink); this.doc.text(variant.short, lx + 13, boxY + 20);
    });
    rgb(this.doc, COLORS.cobalt, "draw"); this.doc.setLineWidth(1.4); this.doc.setLineDashPattern([5, 4], 0);
    this.doc.line(this.margin + 256, boxY + 17, this.margin + 276, boxY + 17);
    this.doc.setLineDashPattern([], 0);
    this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(8.5); rgb(this.doc, COLORS.ink); this.doc.text(seq.floorLabel, this.margin + 283, boxY + 20);
    rgb(this.doc, [253, 236, 237], "fill"); this.doc.rect(chartX, py(seq.floor), chartW, chartY + chartH - py(seq.floor), "F");
    for (const charge of [0, 50, 100]) {
      rgb(this.doc, COLORS.line, "draw"); this.doc.setLineWidth(0.6); this.doc.line(chartX, py(charge), chartX + chartW, py(charge));
      this.doc.setFont("ElijaSans", "normal"); this.doc.setFontSize(7.5); rgb(this.doc, COLORS.muted); this.doc.text(`${charge}%`, chartX - 8, py(charge) + 3, { align: "right" });
    }
    rgb(this.doc, COLORS.cobalt, "draw"); this.doc.setLineWidth(1.4); this.doc.setLineDashPattern([5, 4], 0);
    this.doc.line(chartX, py(seq.floor), chartX + chartW, py(seq.floor));
    this.doc.setLineDashPattern([], 0);
    [0, 1, 2, 3, 4].forEach((index) => {
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(8); rgb(this.doc, COLORS.muted);
      this.doc.text(index === 0 ? seq.startShort : String(index), px(index), chartY + chartH + 16, { align: "center" });
    });
    seq.variants.forEach((variant) => {
      const charges = [seq.startCharge, ...variant.steps.map((step) => step.charge)];
      rgb(this.doc, tone(variant.tips), "draw"); rgb(this.doc, tone(variant.tips), "fill"); this.doc.setLineWidth(2.6);
      charges.slice(1).forEach((charge, index) => this.doc.line(px(index), py(charges[index] ?? charge), px(index + 1), py(charge)));
      charges.forEach((charge, index) => this.doc.circle(px(index), py(charge), 3, "F"));
      const tipIndex = variant.steps.findIndex((step) => step.tipping);
      if (tipIndex >= 0) {
        const tip = variant.steps[tipIndex];
        rgb(this.doc, COLORS.red, "draw"); this.doc.setLineWidth(1.4); this.doc.circle(px(tipIndex + 1), py(tip.charge), 8, "S");
        this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(9); rgb(this.doc, COLORS.ink);
        this.doc.text(`${tip.charge}%`, px(tipIndex + 1), py(tip.charge) + 20, { align: "center" });
      }
    });
    this.y = boxY + 270;
    this.paragraph(seq.same, { size: 10, color: COLORS.ink, bold: true, gap: 10 });
    this.paragraph(seq.boundary, { size: 9, gap: 26 });
    // Research context sits right under the worked example: it frames the numbers, it does not prove them.
    rgb(this.doc, COLORS.yellow, "fill"); this.doc.roundedRect(this.margin, this.y - 6, 60, 4, 2, 2, "F");
    this.y += 16;
    this.paragraph(seq.scienceNote, { size: 9.4, color: COLORS.ink, gap: 8 });
    seq.studies.forEach((study) => {
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(8.6); rgb(this.doc, COLORS.cobalt);
      const line = [study.title, study.journal, study.year].filter(Boolean).join(" · ");
      const lines = this.doc.splitTextToSize(line, this.contentWidth) as string[];
      this.doc.text(lines, this.margin, this.y);
      if (study.doiUrl) this.doc.link(this.margin, this.y - 9, this.contentWidth, lines.length * 12, { url: study.doiUrl });
      this.y += lines.length * 12 + 4;
    });
    this.footer();

    this.addPage(COLORS.sky);
    this.eyebrow(seq.eyebrow);
    const colGap = 12; const colW = (this.contentWidth - colGap) / 2; const top = this.y - 14;
    const labelWidth = colW - 128;
    // Measure first so both lanes share one height and long labels never collide.
    this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(9);
    const rowHeight = (label: string) => Math.max(38, 10 + (this.doc.splitTextToSize(label, labelWidth) as string[]).length * 11 + 14);
    const laneBody = (variant: (typeof seq.variants)[number]) => variant.steps.reduce((sum, step) => sum + rowHeight(step.label) + (step.next ? 18 : 4), 0);
    const height = 78 + Math.max(...seq.variants.map(laneBody)) + 56;
    seq.variants.forEach((variant, index) => {
      const x = this.margin + index * (colW + colGap);
      this.card(x, top, colW, height, COLORS.white);
      rgb(this.doc, variant.tips ? [253, 236, 237] : [228, 245, 238], "fill");
      this.doc.roundedRect(x + 1, top + 1, colW - 2, 62, 6, 6, "F");
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(7.8); rgb(this.doc, tone(variant.tips));
      this.doc.text(variant.short.toUpperCase(), x + 14, top + 19);
      this.doc.setFontSize(12.5); rgb(this.doc, COLORS.ink);
      this.doc.text(this.doc.splitTextToSize(variant.title, colW - 28), x + 14, top + 38);
      let rowY = top + 78;
      variant.steps.forEach((step) => {
        const image = images[step.id];
        if (image) this.doc.addImage(image, "PNG", x + 12, rowY, 34, 34, undefined, "FAST");
        this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(9); rgb(this.doc, COLORS.ink);
        const labelLines = this.doc.splitTextToSize(step.label, labelWidth) as string[];
        this.doc.text(labelLines, x + 54, rowY + 12);
        this.doc.setFont("ElijaSans", "normal"); this.doc.setFontSize(7.6); rgb(this.doc, COLORS.muted);
        this.doc.text(seq.minutesLabel(step.minutes), x + 54, rowY + 12 + labelLines.length * 11 + 2);
        const chipColor: RGB = step.delta > 0 ? COLORS.green : step.delta < 0 ? COLORS.red : COLORS.cobalt;
        rgb(this.doc, chipColor, "fill"); this.doc.roundedRect(x + colW - 66, rowY + 4, 26, 15, 7, 7, "F");
        this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(8.5); rgb(this.doc, COLORS.white);
        this.doc.text(step.glyph, x + colW - 53, rowY + 14.5, { align: "center" });
        rgb(this.doc, step.charge < seq.floor ? COLORS.red : COLORS.ink);
        this.doc.setFontSize(10); this.doc.text(`${step.charge}%`, x + colW - 12, rowY + 15, { align: "right" });
        rowY += rowHeight(step.label);
        if (step.next) {
          const color = step.next === "pinch" ? COLORS.red : COLORS.green;
          rgb(this.doc, color, "fill"); this.doc.roundedRect(x + 28, rowY - 1, 2, 12, 1, 1, "F");
          this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(7.8); rgb(this.doc, color);
          this.doc.text(step.next === "pinch" ? seq.pinch : seq.bridge, x + 38, rowY + 8);
          rowY += 18;
        } else rowY += 4;
      });
      rgb(this.doc, COLORS.line, "draw"); this.doc.setLineWidth(0.6); this.doc.line(x + 12, top + height - 50, x + colW - 12, top + height - 50);
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(9); rgb(this.doc, COLORS.ink);
      this.doc.text(variant.troughLabel, x + 14, top + height - 30);
      rgb(this.doc, tone(variant.tips));
      this.doc.text(this.doc.splitTextToSize(variant.status, colW - 28), x + 14, top + height - 16);
    });
    this.y = top + height + 30;
    this.eyebrow(seq.learn.eyebrow);
    this.heading(seq.learn.title, 18);
    this.paragraph(seq.learn.body, { width: 470, color: COLORS.ink, gap: 12 });
    seq.learn.steps.forEach((item, index) => {
      const text = `${item.title}: ${item.body}`;
      this.doc.setFont("ElijaSans", "normal"); this.doc.setFontSize(10.2);
      this.ensureSpace((this.doc.splitTextToSize(text, this.contentWidth - 30) as string[]).length * 14.5 + 13, seq.learn.eyebrow);
      this.bullet(index + 1, text);
    });
    this.footer();
  }

  science(images: Record<string, string | null>) {
    this.addPage(COLORS.sky);
    this.sectionHeader(this.c.science.eyebrow, this.c.science.title, this.c.science.body, { bodyWidth: 470 });
    this.paragraph(this.c.science.boundary, { size: 9, color: COLORS.ink, bold: true, gap: 18 });
    this.c.science.studies.forEach((study, index) => {
      if (index === 4) {
        this.footer();
        this.addPage(COLORS.sky);
        this.eyebrow(this.c.science.eyebrow);
        this.heading(this.c.science.title, 20);
      }
      const title = study.title;
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(9.5);
      const titleLines = this.doc.splitTextToSize(title, 340) as string[];
      this.doc.setFont("ElijaSans", "normal"); this.doc.setFontSize(8);
      const authorLines = this.doc.splitTextToSize(study.authors ?? "", 340) as string[];
      const cardHeight = Math.max(76, 35 + titleLines.length * 11 + authorLines.length * 9 + 14);
      if (this.y + cardHeight > this.height - 62) {
        this.footer();
        this.addPage(COLORS.sky);
      }
      const cardY = this.y;
      this.card(this.margin, cardY, this.contentWidth, cardHeight, index % 2 === 0 ? COLORS.white : COLORS.paper);
      const cover = images[study.slug];
      if (cover) this.doc.addImage(cover, "PNG", this.margin + 10, cardY + 10, 48, cardHeight - 20, undefined, "FAST");
      else {
        rgb(this.doc, COLORS.sky, "fill"); this.doc.roundedRect(this.margin + 10, cardY + 10, 48, cardHeight - 20, 6, 6, "F");
        this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(17); rgb(this.doc, COLORS.cobalt); this.doc.text("B", this.margin + 34, cardY + cardHeight / 2 + 5, { align: "center" });
      }
      const textX = this.margin + 72;
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(9.5); rgb(this.doc, COLORS.ink);
      this.doc.text(titleLines, textX, cardY + 19);
      let textY = cardY + 19 + titleLines.length * 11 + 5;
      this.doc.setFont("ElijaSans", "normal"); this.doc.setFontSize(8); rgb(this.doc, COLORS.muted);
      if (authorLines.length) { this.doc.text(authorLines, textX, textY); textY += authorLines.length * 9 + 4; }
      this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(7.8); rgb(this.doc, COLORS.cobalt);
      this.doc.text([study.journal, study.year].filter(Boolean).join(" · "), textX, textY);
      if (study.doiUrl) this.doc.link(this.margin, this.y, this.contentWidth, cardHeight, { url: study.doiUrl });
      this.y += cardHeight + 8;
    });
    this.footer();
  }

  closing(hero: string, logo: string) {
    this.addPage(COLORS.navy);
    this.doc.addImage(hero, "JPEG", 0, 0, this.width, 275, undefined, "FAST");
    rgb(this.doc, COLORS.navy, "fill");
    this.doc.rect(0, 264, this.width, this.height - 264, "F");
    this.doc.addImage(logo, "PNG", this.width / 2 - 30, 304, 60, 60, undefined, "FAST");
    this.y = 438;
    this.eyebrow(this.c.source.eyebrow, COLORS.yellow);
    this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(29); rgb(this.doc, COLORS.white);
    this.doc.text(this.doc.splitTextToSize(this.c.source.title, this.contentWidth), this.margin, this.y);
    this.y += 70;
    this.paragraph(this.c.source.body, { width: 450, size: 11.5, color: COLORS.sky, gap: 22 });
    this.paragraph(this.c.source.disclaimer, { width: 450, size: 10, color: COLORS.sky, gap: 30 });
    this.doc.setFont("ElijaSans", "bold"); this.doc.setFontSize(10); rgb(this.doc, COLORS.yellow);
    this.doc.text(new URL(this.c.meta.sourceRoot).hostname, this.margin, this.y);
    this.doc.link(this.margin, this.y - 12, 280, 20, { url: this.c.meta.sourceUrl });
  }

  finish() {
    const total = this.doc.getNumberOfPages();
    for (let page = 2; page < total; page += 1) {
      this.doc.setPage(page);
    }
  }

}