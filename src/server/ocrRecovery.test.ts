/**
 * Step 3 (Recovery Scan) — unit tests covering:
 *   1. Dedupe: existing documents_registry row is reused (no new insert).
 *   2. Guardrail: future_timeline_items is NEVER touched, regardless of gate.
 *   3. Idempotency: a file with a terminal drive_ingest_log row is skipped.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Tracker = {
  table: string;
  selects: number;
  inserts: number;
  upserts: number;
  rows: unknown[];
};
const trackers: Tracker[] = [];

// Mutable mocks per test
let existingLogStatus: string | null = null;
let existingDocId: string | null = null;
let driveFiles: Array<{ id: string; name: string; mimeType: string }> = [];

vi.mock("@/integrations/supabase/client.server", () => {
  const makeChain = (table: string) => {
    const t: Tracker = { table, selects: 0, inserts: 0, upserts: 0, rows: [] };
    trackers.push(t);
    const chain: any = {
      select: () => {
        t.selects += 1;
        return chain;
      },
      insert: (row: unknown) => {
        t.inserts += 1;
        t.rows.push(row);
        return chain;
      },
      upsert: (row: unknown) => {
        t.upserts += 1;
        t.rows.push(row);
        return chain;
      },
      update: () => chain,
      eq: () => chain,
      filter: () => chain,
      not: () => chain,
      in: () => chain,
      or: () => chain,
      limit: () => chain,
      maybeSingle: async () => {
        if (table === "drive_ingest_log") {
          return { data: existingLogStatus ? { status: existingLogStatus } : null };
        }
        if (table === "documents_registry") {
          return existingDocId ? { data: { id: existingDocId } } : { data: null };
        }
        if (table === "family_settings") {
          return { data: { drive_processed_folder_id: "processed-folder", backfill_threshold_months: 6 } };
        }
        if (table === "health_metric_types") {
          return { data: null };
        }
        return { data: null };
      },
      single: async () => ({ data: { id: "new-doc-id" }, error: null }),
    };
    return chain;
  };
  return {
    supabaseAdmin: {
      from: (table: string) => makeChain(table),
      storage: {
        from: () => ({
          upload: async () => ({ error: null }),
        }),
      },
    },
  };
});

vi.mock("./driveClient.server", () => ({
  listFolderPdfs: async () => driveFiles,
  downloadFile: async () => ({ bytes: new Uint8Array([1, 2, 3, 4]), mimeType: "application/pdf" }),
}));

vi.mock("./ocr.server", async () => {
  const actual = (await vi.importActual("./ocr.server")) as Record<string, unknown>;
  return {
    ...actual,
    extractWithGemini: async () => ({
      suggested_title: "Befund",
      document_type: "lab_result",
      document_date: "2024-01-15",
      tags: ["labor"],
      summary: "summary",
      origin_label: "Labor X",
      measurements: [
        { metric_key: "hb", value_numeric: 13.4, unit: "g/dL", observed_date: "2024-01-15" },
      ],
      future_items: [
        { title: "Should be ignored", kind: "todo", priority: "normal", notes: null, due_date: null, due_time: null },
      ],
    }),
    // Force these to no-op to isolate the recovery flow under test.
    insertMeasurements: async () => 1,
    loadBackfillThresholdMonths: async () => 6,
  };
});

beforeEach(() => {
  trackers.length = 0;
  existingLogStatus = null;
  existingDocId = null;
  driveFiles = [
    { id: "file-A", name: "scan.pdf", mimeType: "application/pdf" },
  ];
});
afterEach(() => {
  vi.clearAllMocks();
});

describe("recoveryScanProcessedFolder — Step 3 (Recovery Scan)", () => {
  it("reuses an existing documents_registry row and does NOT insert a new one", async () => {
    existingDocId = "doc-already-here";
    const { recoveryScanProcessedFolder } = await import("./ocrRecovery.server");
    const summary = await recoveryScanProcessedFolder({ familyId: "fam-1" });
    expect(summary.scanned).toBe(1);
    expect(summary.reusedDocs).toBe(1);
    expect(summary.newDocs).toBe(0);
    const docInserts = trackers
      .filter((t) => t.table === "documents_registry")
      .reduce((s, t) => s + t.inserts, 0);
    expect(docInserts).toBe(0);
    // Cold dynamic import of the OCR server module is slow under a full-suite
    // run; the assertions themselves are instant.
  }, 45_000);


  it("NEVER inserts future_timeline_items, even when fresh items are extracted", async () => {
    const { recoveryScanProcessedFolder } = await import("./ocrRecovery.server");
    await recoveryScanProcessedFolder({ familyId: "fam-1" });
    const futureInserts = trackers
      .filter((t) => t.table === "future_timeline_items")
      .reduce((s, t) => s + t.inserts, 0);
    expect(futureInserts).toBe(0);
  });

  it("skips files that already have a terminal drive_ingest_log row", async () => {
    existingLogStatus = "recovery_processed";
    const { recoveryScanProcessedFolder } = await import("./ocrRecovery.server");
    const summary = await recoveryScanProcessedFolder({ familyId: "fam-1" });
    expect(summary.skipped).toBe(1);
    expect(summary.newDocs).toBe(0);
    expect(summary.reusedDocs).toBe(0);
    const docInserts = trackers
      .filter((t) => t.table === "documents_registry")
      .reduce((s, t) => s + t.inserts, 0);
    expect(docInserts).toBe(0);
  });

  it("inserts a new documents_registry row with source=google_drive_recovery when no match exists", async () => {
    const { recoveryScanProcessedFolder } = await import("./ocrRecovery.server");
    const summary = await recoveryScanProcessedFolder({ familyId: "fam-1" });
    expect(summary.newDocs).toBe(1);
    const docInsertRows = trackers
      .filter((t) => t.table === "documents_registry")
      .flatMap((t) => t.rows) as Array<{ metadata?: { source?: string; recovery_scan?: boolean } }>;
    expect(docInsertRows.length).toBe(1);
    expect(docInsertRows[0].metadata?.source).toBe("google_drive_recovery");
    expect(docInsertRows[0].metadata?.recovery_scan).toBe(true);
  });

  it("flags truncated=true and reports remaining when files exceed limit", async () => {
    driveFiles = Array.from({ length: 5 }, (_, i) => ({
      id: `file-${i}`,
      name: `scan-${i}.pdf`,
      mimeType: "application/pdf",
    }));
    const { recoveryScanProcessedFolder } = await import("./ocrRecovery.server");
    const summary = await recoveryScanProcessedFolder({
      familyId: "fam-1",
      limit: 2,
    });
    expect(summary.scanned).toBe(2);
    expect(summary.totalFound).toBe(5);
    expect(summary.remaining).toBe(3);
    expect(summary.truncated).toBe(true);
  });

  it("does NOT mark truncated when the whole folder fits in the limit", async () => {
    driveFiles = [
      { id: "only-one", name: "scan.pdf", mimeType: "application/pdf" },
    ];
    const { recoveryScanProcessedFolder } = await import("./ocrRecovery.server");
    const summary = await recoveryScanProcessedFolder({
      familyId: "fam-1",
      limit: 25,
    });
    expect(summary.remaining).toBe(0);
    expect(summary.truncated).toBe(false);
  });
});
