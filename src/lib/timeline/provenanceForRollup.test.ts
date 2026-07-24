import { describe, expect, it } from "vitest";

import {
  buildDocsByDay,
  rebucketForDocNeighbor,
  shiftIsoDay,
} from "./provenanceForRollup";

describe("buildDocsByDay", () => {
  it("returns empty map for no rows", () => {
    expect(buildDocsByDay([]).size).toBe(0);
  });

  it("medical types (lab, klinik, befund, arzt) → google_drive_ocr + label", () => {
    const m = buildDocsByDay([
      { dayDate: "2026-05-15", documentType: "lab_report", title: "WBC panel", originLabel: "Klinikum Josephinum" },
      { dayDate: "2026-05-18", documentType: "Arztbrief", title: "Visit summary", originLabel: null },
      { dayDate: "2026-05-22", documentType: "Befund", title: null, originLabel: "Praxis Dr. Müller" },
    ]);
    expect(m.get("2026-05-15")).toEqual({
      source: "google_drive_ocr",
      originLabel: "Klinikum Josephinum",
    });
    expect(m.get("2026-05-18")?.originLabel).toBe("Visit summary");
    expect(m.get("2026-05-22")?.originLabel).toBe("Praxis Dr. Müller");
  });

  it("empty documentType is treated as medical (OCR pipeline default)", () => {
    const m = buildDocsByDay([
      { dayDate: "2026-05-25", documentType: null, title: "Untyped", originLabel: null },
      { dayDate: "2026-05-26", documentType: "", title: "Also untyped", originLabel: null },
    ]);
    expect(m.get("2026-05-25")?.source).toBe("google_drive_ocr");
    expect(m.get("2026-05-26")?.source).toBe("google_drive_ocr");
  });

  it("non-medical types (receipt, invoice) are ignored", () => {
    const m = buildDocsByDay([
      { dayDate: "2026-05-15", documentType: "receipt", title: "Coffee", originLabel: null },
      { dayDate: "2026-05-16", documentType: "invoice", title: "Hosting", originLabel: null },
    ]);
    expect(m.size).toBe(0);
  });

  it("first medical doc wins per day", () => {
    const m = buildDocsByDay([
      { dayDate: "2026-05-15", documentType: "lab", title: "first", originLabel: "Clinic A" },
      { dayDate: "2026-05-15", documentType: "lab", title: "second", originLabel: "Clinic B" },
    ]);
    expect(m.get("2026-05-15")?.originLabel).toBe("Clinic A");
  });

  it("originLabel falls back to title when missing/blank", () => {
    const m = buildDocsByDay([
      { dayDate: "d", documentType: "befund", title: "Lab report 2026", originLabel: "   " },
    ]);
    expect(m.get("d")?.originLabel).toBe("Lab report 2026");
  });

  it("everything blank → originLabel = null but source still set", () => {
    const m = buildDocsByDay([
      { dayDate: "d", documentType: "arzt", title: null, originLabel: null },
    ]);
    expect(m.get("d")).toEqual({ source: "google_drive_ocr", originLabel: null });
  });
});

describe("shiftIsoDay", () => {
  it("shifts by ±n days deterministically", () => {
    expect(shiftIsoDay("2026-05-15", -1)).toBe("2026-05-14");
    expect(shiftIsoDay("2026-05-15", 1)).toBe("2026-05-16");
    expect(shiftIsoDay("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftIsoDay("2024-03-01", -1)).toBe("2024-02-29"); // leap year
  });

  it("returns input on garbage", () => {
    expect(shiftIsoDay("nope", 1)).toBe("nope");
  });
});

describe("rebucketForDocNeighbor", () => {
  const docs = new Set(["2026-05-15", "2026-05-18"]);

  it("no rebucket when parsed day already has a doc", () => {
    expect(rebucketForDocNeighbor("2026-05-15", "2026-05-15T12:00:00.000Z", docs)).toBe("2026-05-15");
  });

  it("no rebucket when neither parsed nor neighbours have docs", () => {
    expect(rebucketForDocNeighbor("2026-01-01", "2026-01-01T00:30:00.000Z", docs)).toBe("2026-01-01");
  });

  it("rebuckets to previous day when observedAt is near midnight UTC and neighbour has doc", () => {
    // Parsed Berlin day = 2026-05-16, observed_at = 23:30 UTC on 05-15 (= 01:30 Berlin DST = 05-16 Berlin)
    // Previous neighbour 2026-05-15 has a doc → re-bucket back to 2026-05-15.
    expect(
      rebucketForDocNeighbor("2026-05-16", "2026-05-15T23:30:00.000Z", docs),
    ).toBe("2026-05-15");
  });

  it("rebuckets to next day when neighbour has doc and parsed day is empty", () => {
    expect(
      rebucketForDocNeighbor("2026-05-17", "2026-05-17T01:00:00.000Z", docs),
    ).toBe("2026-05-18");
  });

  it("does NOT rebucket when observedAt is mid-day (not near a boundary)", () => {
    expect(
      rebucketForDocNeighbor("2026-05-17", "2026-05-17T12:00:00.000Z", docs),
    ).toBe("2026-05-17");
  });

  it("prefers previous over next when both neighbours have docs", () => {
    const both = new Set(["2026-05-15", "2026-05-17"]);
    expect(rebucketForDocNeighbor("2026-05-16", "2026-05-16T00:30:00.000Z", both)).toBe("2026-05-15");
  });
});
