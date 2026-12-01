/**
 * Printable A4 picture card: a 10 × 10 cm card with scissor cut lines on top,
 * a white fridge knowledge card below (bear art, core, ice-blue tip, source,
 * vector QR) and the Elija OS brand. jsPDF loads lazily.
 */
import type { PdfNugget } from "@elija-os/core/catalog/pdfNuggets";

const regularFontUrl = "/pdfjs/standard_fonts/LiberationSans-Regular.ttf";
const boldFontUrl = "/pdfjs/standard_fonts/LiberationSans-Bold.ttf";
const NAVY: [number, number, number] = [21, 45, 83];
const INK: [number, number, number] = [40, 48, 64];

async function fontBase64(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`pdf-font-unavailable:${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function imagePng(url: string, background: string, mode: "contain" | "cover" = "contain", size = 1200, jpeg = false, quality = 0.85) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("pdf-image-unavailable");
  const bitmap = await createImageBitmap(await res.blob());
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("pdf-canvas-unavailable");
  ctx.fillStyle = background; ctx.fillRect(0, 0, size, size);
  const scale = (mode === "cover" ? Math.max : Math.min)(size / bitmap.width, size / bitmap.height);
  const w = bitmap.width * scale, h = bitmap.height * scale;
  ctx.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
  if (background === "#ffffff") {
    // near-white paper tones → pure white, so art melts into the white card without a visible square
    const img = ctx.getImageData(0, 0, size, size), d = img.data;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 238 && d[i + 1] > 238 && d[i + 2] > 238) { d[i] = d[i + 1] = d[i + 2] = 255; }
    ctx.putImageData(img, 0, 0);
  }
  return canvas.toDataURL(mode === "cover" || jpeg ? "image/jpeg" : "image/png", quality);
}
export const optional = (p: Promise<string>) => p.catch(() => null);

export type ActivityCardPdfInput = { imageUrl: string; label: string; themeLabel: string; inverted: boolean; footer: string; fileName: string; nugget?: PdfNugget; nuggetImageUrl?: string; activityTitle?: string; pageUrl?: string };

export type Doc = InstanceType<typeof import("jspdf").jsPDF>;

/** Small drawn scissors (no font glyph needed), blades pointing right. */
export function scissors(doc: Doc, x: number, y: number) {
  doc.setDrawColor(90); doc.setLineWidth(0.35); doc.setLineDashPattern([], 0);
  doc.circle(x, y - 1.3, 1, "S"); doc.circle(x, y + 1.3, 1, "S");
  doc.line(x + 0.9, y - 0.9, x + 5, y + 0.8); doc.line(x + 0.9, y + 0.9, x + 5, y - 0.8);
}

/** Crisp vector QR (filled navy modules), no raster. */
export async function vectorQr(doc: Doc, text: string, x: number, y: number, size: number) {
  const { create } = await import("qrcode");
  const qr = create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size, m = size / n;
  doc.setFillColor(...NAVY);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) doc.rect(x + c * m, y + r * m, m + 0.02, m + 0.02, "F");
}

function dashedRect(doc: Doc, x: number, y: number, w: number, h: number) {
  doc.setDrawColor(130); doc.setLineWidth(0.3); doc.setLineDashPattern([2, 1.5], 0);
  doc.rect(x, y, w, h, "S");
  doc.setLineDashPattern([], 0);
}

/** Content of the fridge card below the picture card — one layout for science and Elija OS cards. */
export type FridgeCard = {
  chip: string; bridge: string; headline: string;
  topLabel: string; top: string; boxLabel: string; box: string;
  footLabel: string; footLines: string[]; footLink: string;
  qrUrl?: string; qrTitle: string; qrHint: string;
};

export type PdfLocale = "de" | "en";

export function knowledgeFridgeCard(n: { id: number; headline: string; core: string; tip: string; source: string; link: string; studySlug?: string | null }, activityTitle: string, pageUrl?: string, locale: PdfLocale = "de"): FridgeCard {
  if (locale === "en") return {
    chip: `GOOD TO KNOW · NO. ${String(n.id).padStart(2, "0")}`,
    bridge: `Research insight for the card \u201C${activityTitle}\u201D`,
    headline: n.headline, topLabel: "THE CORE", top: n.core,
    boxLabel: "MAKING IT WORK DAY TO DAY · FOR PARENTS & CARERS", box: n.tip,
    footLabel: n.link.includes("/science/") ? "SOURCE" : "LEARN MORE", footLines: [n.source], footLink: n.link,
    qrUrl: pageUrl, qrTitle: "Use the card online & read the study", qrHint: "Scan the QR code with your phone \u2192",
  };
  return {
    chip: `GUT ZU WISSEN · NR. ${String(n.id).padStart(2, "0")}`,
    bridge: `Wissenschafts-Impuls passend zur Karte \u201E${activityTitle}\u201C`,
    headline: n.headline, topLabel: "DER KERN", top: n.core,
    boxLabel: "SO GELINGT ES IM ALLTAG · FÜR ELTERN & UMFELD", box: n.tip,
    footLabel: n.link.includes("/science/") ? "QUELLE" : "MEHR DAZU", footLines: [n.source], footLink: n.link,
    qrUrl: pageUrl, qrTitle: "Karte digital nutzen & Studie lesen", qrHint: "QR-Code mit dem Handy scannen \u2192",
  };
}

export function promoFridgeCard(p: { headline: string; paper: string; app: string }, activityTitle: string, demoUrl: string, locale: PdfLocale = "de"): FridgeCard {
  if (locale === "en") return {
    chip: "ELIJA OS · EVERYDAY HELPER",
    bridge: `FROM PAPER TO A DIGITAL PLAN · \u201C${activityTitle}\u201D`,
    headline: p.headline, topLabel: "EVERYDAY LIFE WITH PAPER & VELCRO", top: p.paper,
    boxLabel: "HOW ELIJA OS HELPS YOU LIVE", box: p.app,
    footLabel: "TRY IT FOR FREE", footLines: ["No sign-up, right in your browser:"], footLink: demoUrl.replace(/^https:\/\//, ""),
    qrUrl: demoUrl, qrTitle: "Try Elija OS for free", qrHint: "Scan the QR code with your phone \u2192",
  };
  return {
    chip: "ELIJA OS · ALLTAGS-HELFER",
    bridge: `VOM PAPIER ZUM DIGITALEN PLAN · \u201E${activityTitle}\u201C`,
    headline: p.headline, topLabel: "ALLTAG MIT PAPIER & KLETT", top: p.paper,
    boxLabel: "SO HILFT DIR ELIJA OS LIVE", box: p.app,
    footLabel: "KOSTENLOS AUSPROBIEREN", footLines: ["Ohne Anmeldung direkt im Browser testen:"], footLink: demoUrl.replace(/^https:\/\//, ""),
    qrUrl: demoUrl, qrTitle: "Elija OS gratis ausprobieren", qrHint: "QR-Code mit dem Handy scannen \u2192",
  };
}

export async function loadFonts(doc: Doc) {
  const [regular, bold] = await Promise.all([fontBase64(regularFontUrl), fontBase64(boldFontUrl)]);
  doc.addFileToVFS("R.ttf", regular); doc.addFont("R.ttf", "Sans", "normal");
  doc.addFileToVFS("B.ttf", bold); doc.addFont("B.ttf", "Sans", "bold");
}

export type CardPage = { picture: string; pictureKey: string; label: string; themeLabel: string; inverted: boolean; footer: string; fridge?: FridgeCard; art?: string | null; artKey?: string; logo?: string | null; locale?: PdfLocale };

/** Draws one A4 page: picture card on top, fridge card below. Image keys let jsPDF reuse repeated art. */
export async function drawCardPage(doc: Doc, p: CardPage) {
  const card = 100, x = (210 - card) / 2, y = 22, labelH = 18, h = card + labelH;
  if (p.inverted) { doc.setFillColor(0, 0, 0); doc.rect(x, y, card, h, "F"); }
  doc.addImage(p.picture, p.picture.startsWith("data:image/png") ? "PNG" : "JPEG", x + 4, y + 4, card - 8, card - 8, p.pictureKey, "FAST");
  doc.setFont("Sans", "bold");
  let ls = 22; doc.setFontSize(ls);
  while (ls > 14 && doc.getTextWidth(p.label) > card - 10) doc.setFontSize((ls -= 1));
  doc.setTextColor(p.inverted ? 255 : 20, p.inverted ? 255 : 33, p.inverted ? 255 : 61);
  doc.text(p.label, 105, y + card + 10, { align: "center" });
  dashedRect(doc, x, y, card, h);
  scissors(doc, x - 8, y);
  doc.setFont("Sans", "normal"); doc.setFontSize(9); doc.setTextColor(110);
  doc.text(p.themeLabel, x + card, y - 3, { align: "right" });

  const n = p.fridge, art = p.art, logo = p.logo;
  if (n) {
    const ICE: [number, number, number] = [244, 247, 251];
    doc.setFont("Sans", "normal"); doc.setFontSize(8.5); doc.setTextColor(90);
    doc.text(p.locale === "en" ? "Tip: Cut off below and pin it to the fridge or hand it to grandparents & carers." : "Tipp: Unten abtrennen und an den Kühlschrank pinnen oder an Großeltern & Begleiter weitergeben.", 105, 145, { align: "center" });
    doc.setDrawColor(130); doc.setLineWidth(0.3); doc.setLineDashPattern([2, 1.5], 0);
    doc.line(20, 148, 190, 148); doc.setLineDashPattern([], 0);
    scissors(doc, 12, 148);

    const bx = 20, by = 152, bw = 170, bh = 124, L = 26, R = 184;
    doc.setFillColor(255, 255, 255); doc.setDrawColor(200, 208, 220); doc.setLineWidth(0.3);
    doc.roundedRect(bx, by, bw, bh, 4, 4, "FD");
    doc.setFont("Sans", "bold"); doc.setFontSize(8); doc.setTextColor(...NAVY);
    const kw = doc.getTextWidth(n.chip) + 7;
    doc.setFillColor(...ICE); doc.roundedRect(L, 157, kw, 6.5, 3.25, 3.25, "F");
    doc.text(n.chip, L + 3.5, 161.4);
    doc.setFont("Sans", "normal"); doc.setFontSize(8.5); doc.setTextColor(90);
    doc.text(n.bridge, R, 161.4, { align: "right", maxWidth: R - L - kw - 6 });
    doc.setFont("Sans", "bold"); doc.setFontSize(14); doc.setTextColor(...NAVY);
    const head = (doc.splitTextToSize(n.headline, R - L) as string[]).slice(0, 2);
    doc.text(head, L, head.length > 1 ? 172 : 177, { lineHeightFactor: 1.2 });
    if (art) doc.addImage(art, "JPEG", L, 186, 50, 50, p.artKey, "FAST");
    const bxT = art ? 80 : L, tx = bxT + 4, tw = R - tx;
    let fs = 9.5, core: string[] = [], tip: string[] = [], coreH = 0, tipH = 0;
    for (; fs >= 7.5; fs -= 0.25) {
      doc.setFont("Sans", "normal"); doc.setFontSize(fs);
      const lh = fs * 0.3528 * 1.32;
      core = doc.splitTextToSize(n.top, tw) as string[];
      tip = doc.splitTextToSize(n.box, tw - 4) as string[];
      coreH = 5 + core.length * lh; tipH = 14 + tip.length * lh;
      if (184 + coreH + 3 + tipH <= 248) break;
    }
    const lh = fs * 0.3528 * 1.32;
    doc.setFont("Sans", "bold"); doc.setFontSize(8); doc.setTextColor(...NAVY); doc.text(n.topLabel, tx, 187);
    doc.setFont("Sans", "normal"); doc.setFontSize(fs); doc.setTextColor(...INK);
    doc.text(core, tx, 191.5, { lineHeightFactor: 1.32 });
    const ty = 184 + coreH + 3;
    doc.setFillColor(...ICE); doc.roundedRect(bxT, ty, R - bxT, tipH, 3, 3, "F");
    doc.setFont("Sans", "bold"); doc.setFontSize(8); doc.setTextColor(...NAVY);
    doc.text(n.boxLabel, tx, ty + 5.5);
    doc.setFont("Sans", "normal"); doc.setFontSize(fs); doc.setTextColor(...INK);
    doc.text(tip, tx, ty + 10 + lh * 0.55, { lineHeightFactor: 1.32 });
    doc.setDrawColor(220, 226, 235); doc.setLineWidth(0.25); doc.line(L, 251, R, 251);
    doc.setFont("Sans", "bold"); doc.setFontSize(8); doc.setTextColor(...NAVY);
    doc.text(n.footLabel, L, 256);
    doc.setFont("Sans", "normal"); doc.setFontSize(8.5); doc.setTextColor(...INK);
    const src = (doc.splitTextToSize(n.footLines.join(" "), 78) as string[]).slice(0, 2);
    doc.text(src, L, 260.5);
    doc.setTextColor(...NAVY); doc.text(n.footLink, L, 260.5 + src.length * 3.8);
    const rx = 162;
    doc.setFont("Sans", "bold"); doc.setFontSize(11); doc.setTextColor(...NAVY);
    const brandW = doc.getTextWidth("Elija OS");
    doc.text("Elija OS", rx, 258.5, { align: "right" });
    if (logo) doc.addImage(logo, "PNG", rx - brandW - 7.5, 254.2, 6, 6, "elija-logo", "FAST");
    doc.setFont("Sans", "normal"); doc.setFontSize(7.5); doc.text(p.locale === "en" ? "Online daily planner for autism" : "Online-Tagesplaner für Autismus", rx, 262, { align: "right" });
    doc.setFont("Sans", "bold"); doc.setFontSize(8); doc.text(n.qrTitle, rx, 267.5, { align: "right" });
    doc.setFont("Sans", "normal"); doc.setFontSize(7.5); doc.text(n.qrHint, rx, 271, { align: "right" });
    if (n.qrUrl) await vectorQr(doc, n.qrUrl, 166, 254, 18);
  }
  doc.setFont("Sans", "normal"); doc.setFontSize(9); doc.setTextColor(90);
  doc.text(p.footer, 105, 291, { align: "center", maxWidth: 180 });
}

export async function downloadActivityCardPdf(input: ActivityCardPdfInput) {
  const [{ jsPDF }, png, logo, art] = await Promise.all([
    import("jspdf"),
    imagePng(input.imageUrl, input.inverted ? "#000000" : "#ffffff"),
    optional(imagePng("/elija-logo.png", "#ffffff", "contain", 300)),
    input.nuggetImageUrl ? optional(imagePng(input.nuggetImageUrl, "#ffffff", "cover", 500)) : Promise.resolve(null),
  ]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  await loadFonts(doc);
  const title = input.activityTitle ?? input.label;
  await drawCardPage(doc, {
    picture: png, pictureKey: "picture", label: input.label, themeLabel: input.themeLabel, inverted: input.inverted, footer: input.footer,
    fridge: input.nugget ? knowledgeFridgeCard(input.nugget, title, input.pageUrl) : undefined, art, artKey: "art", logo,
  });
  doc.save(input.fileName);
}
