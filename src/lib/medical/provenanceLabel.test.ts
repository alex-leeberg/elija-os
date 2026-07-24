import { describe, expect, it } from "vitest";

import { formatProvenance } from "./provenanceLabel";

const t = (k: string, opts?: { defaultValue?: string }) => {
  const map: Record<string, string> = {
    "provenance.manual": "Manuell eingetragen",
    "provenance.document": "Dokument",
    "provenance.appleHealth": "Apple Health",
    "provenance.device": "Gerät",
    "provenance.agent": "Assistent",
  };
  return map[k] ?? opts?.defaultValue ?? k;
};

describe("formatProvenance", () => {
  it("returns null when source + origin both empty", () => {
    expect(formatProvenance({ source: null }, t)).toBeNull();
    expect(formatProvenance({ source: "", originLabel: "" }, t)).toBeNull();
  });

  it("ocr_drive with origin → clinic label, doc icon", () => {
    expect(
      formatProvenance(
        { source: "ocr_drive", originLabel: "Klinikum Josephinum" },
        t,
      ),
    ).toMatchObject({
      text: "Klinikum Josephinum",
      kind: "document",
      isDocument: true,
      isDevice: false,
    });
  });

  it("ocr_drive without origin → 'Dokument', doc icon", () => {
    expect(formatProvenance({ source: "google_drive_ocr" }, t)).toMatchObject({
      text: "Dokument",
      kind: "document",
      isDocument: true,
    });
  });

  it("manual sources map to 'Manuell eingetragen'", () => {
    for (const s of ["manual", "manual_ui", "manual_bulk", "web_app_log", "admin"]) {
      expect(formatProvenance({ source: s }, t)).toMatchObject({
        text: "Manuell eingetragen",
        kind: "manual",
        isDocument: false,
        isDevice: false,
      });
    }
  });

  it("apple_health / healthkit / shortcut_api → device branch with 'Apple Health'", () => {
    for (const s of ["apple_health", "healthkit", "shortcut_api", "health_auto_export"]) {
      expect(formatProvenance({ source: s }, t)).toMatchObject({
        text: "Apple Health",
        kind: "device",
        isDevice: true,
        isDocument: false,
      });
    }
  });

  it("device source prefers origin label when present", () => {
    expect(
      formatProvenance(
        { source: "apple_health", originLabel: "iPhone von Elija" },
        t,
      ),
    ).toMatchObject({
      text: "iPhone von Elija",
      kind: "device",
      isDevice: true,
    });
  });

  it("free-form device origin → device branch via pattern", () => {
    expect(formatProvenance({ source: "Apple Watch von Elija" }, t)).toMatchObject({
      text: "Apple Watch von Elija",
      kind: "device",
      isDevice: true,
    });
    expect(
      formatProvenance({ source: "external", originLabel: "Garmin Fenix 7" }, t),
    ).toMatchObject({
      kind: "device",
      isDevice: true,
    });
  });

  it("agent source maps to 'Assistent'", () => {
    expect(formatProvenance({ source: "agent" }, t)).toMatchObject({
      text: "Assistent",
      kind: "agent",
    });
  });

  it("unknown source never produces an empty chip", () => {
    const out = formatProvenance({ source: "weird_new_thing" }, t);
    expect(out).not.toBeNull();
    expect(out!.text.length).toBeGreaterThan(0);
    expect(out!.kind).toBe("other");
  });
});
