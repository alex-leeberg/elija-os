/**
 * Phase 2 (Item 4) — Provenance labelling.
 *
 * Maps a raw `health_observations.source` + optional `origin_label` into a
 * short human label used by Timeline chips and Somatogram tooltips.
 *
 * Pure: no React, no i18next instance. Callers pass a `t()` bound to the
 * `history` namespace (key `provenance.*`).
 *
 * Polish sweep (post-Master-Epic): added explicit `device` branch so
 * Apple Health / shortcut / wearable entries render with a small Activity
 * icon + localized label instead of leaking the raw source string. Also
 * added `agent` branch for AI-brain inserts. The whitelist below covers
 * every source value that currently exists in `health_observations` plus
 * the forward-looking ingest paths (Apple Health, Shortcuts API).
 */
export type ProvenanceInput = {
  source: string | null | undefined;
  originLabel?: string | null | undefined;
};

export type ProvenanceKind = "document" | "manual" | "device" | "agent" | "rollup" | "other";

export type ProvenanceLabel = {
  /** Short display text (e.g. "Klinikum Josephinum" or "Manuell eingetragen"). */
  text: string;
  /** Coarse category drives icon + styling at the call site. */
  kind: ProvenanceKind;
  /** Back-compat: true when this came from a document (Drive OCR / lab). */
  isDocument: boolean;
  /** True when this came from a wearable / Apple Health / device export. */
  isDevice: boolean;
};

const DOC_SOURCES = new Set([
  "ocr_drive",
  "google_drive_ocr",
  "lab_pdf",
  "document",
]);
const MANUAL_SOURCES = new Set([
  "manual",
  "manual_ui",
  "manual_bulk",
  "web_app_log",
  "admin",
]);
const DEVICE_SOURCES = new Set([
  "apple_health",
  "shortcut_api",
  "health_auto_export",
  "healthkit",
  "garmin",
  "fitbit",
  "wearable",
]);
const AGENT_SOURCES = new Set(["agent", "bear_agent", "brain"]);
const ROLLUP_SOURCES = new Set(["rollup"]);

// Free-form origin/source strings sometimes carry the device name directly
// (e.g. "Apple Watch von Elija"). Detect these so we still render with the
// device icon and a short label.
const DEVICE_PATTERN = /apple\s*watch|iphone|airpods|garmin|fitbit|wearable|sensor|healthkit/i;

export function formatProvenance(
  input: ProvenanceInput,
  t: (key: string, opts?: { defaultValue?: string }) => string,
): ProvenanceLabel | null {
  const source = (input.source ?? "").trim();
  const origin = (input.originLabel ?? "").trim();
  if (!source && !origin) return null;

  if (DOC_SOURCES.has(source)) {
    return {
      text: origin || t("provenance.document", { defaultValue: "Document" }),
      kind: "document",
      isDocument: true,
      isDevice: false,
    };
  }
  if (MANUAL_SOURCES.has(source)) {
    return {
      text: origin || t("provenance.manual", { defaultValue: "Manual entry" }),
      kind: "manual",
      isDocument: false,
      isDevice: false,
    };
  }
  if (DEVICE_SOURCES.has(source)) {
    // Prefer a friendly label per known device source; fall back to the
    // origin (e.g. user-supplied device name) or the generic "Device" string.
    const friendly =
      source === "apple_health" || source === "healthkit"
        ? t("provenance.appleHealth", { defaultValue: "Apple Health" })
        : source === "shortcut_api" || source === "health_auto_export"
          ? t("provenance.appleHealth", { defaultValue: "Apple Health" })
          : t("provenance.device", { defaultValue: "Device" });
    return {
      text: origin || friendly,
      kind: "device",
      isDocument: false,
      isDevice: true,
    };
  }
  if (AGENT_SOURCES.has(source)) {
    return {
      text: origin || t("provenance.agent", { defaultValue: "Assistant" }),
      kind: "agent",
      isDocument: false,
      isDevice: false,
    };
  }
  if (ROLLUP_SOURCES.has(source)) {
    return {
      text: origin || t("provenance.rollup", { defaultValue: "Recorded value" }),
      kind: "rollup",
      isDocument: false,
      isDevice: false,
    };
  }

  // Pattern-detect free-form device strings (e.g. "Apple Watch von Elija").
  if (DEVICE_PATTERN.test(source) || DEVICE_PATTERN.test(origin)) {
    return {
      text:
        origin ||
        source ||
        t("provenance.device", { defaultValue: "Device" }),
      kind: "device",
      isDocument: false,
      isDevice: true,
    };
  }

  // Unknown source — show origin if present, else the raw source string,
  // never an empty chip.
  return {
    text:
      origin ||
      source ||
      t("provenance.manual", { defaultValue: "Manual entry" }),
    kind: "other",
    isDocument: false,
    isDevice: false,
  };
}
