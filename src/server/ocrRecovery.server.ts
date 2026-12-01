/**
 * Step 3 (Recovery Scan) — re-process PDFs that already live in the
 * Drive **Processed** folder so historical clinical observations land in
 * `health_observations` without creating duplicate documents, future-timeline
 * items, or task spam.
 *
 * Guardrails:
 *  - Forces `allowFutureItems = false` for the entire flow (no tasks / no
 *    appointments are ever created here, regardless of the document age).
 *  - Never moves or renames files (they are already in Processed).
 *  - Idempotent: skips files whose `drive_ingest_log` row is already in a
 *    terminal state (`processed`, `recovery_processed`, `processed_move_failed`).
 *  - Dedupes documents against `documents_registry` via `metadata->>drive_file_id`
 *    first, falling back to `metadata->>content_hash`. Reuses the existing
 *    document id when found; otherwise uploads + inserts a new row with
 *    `metadata.source = 'google_drive_recovery'`.
 *  - Measurement inserts rely on the existing partial unique index
 *    `uniq_health_obs_ocr_per_doc_metric_time` for idempotency.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { listFolderPdfs, downloadFile, type DriveFile } from "./driveClient.server";
import {
  extractWithGemini,
  insertMeasurements,
  loadBackfillThresholdMonths,
  safeFilename,
  sha256Hex,
  STORAGE_BUCKET,
} from "./ocr.server";
import { evaluateBackfillGate } from "@/lib/medical/backfillGate";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";

const EXTRACTION_MODEL = "google/gemini-2.5-flash";
const RECOVERY_SOURCE = "google_drive_recovery";

export type RecoveryFileResult = {
  driveFileId: string;
  driveFileName: string;
  status: "new" | "reused" | "skipped" | "failed";
  documentId?: string;
  measurementsInserted?: number;
  error?: string;
};

export type RecoveryScanSummary = {
  scanned: number;
  newDocs: number;
  reusedDocs: number;
  skipped: number;
  failed: number;
  measurementsInserted: number;
  /** Number of PDFs found in the Processed folder (before limit / timeout). */
  totalFound: number;
  /** PDFs the scan did NOT touch this run (limit reached or budget exhausted). */
  remaining: number;
  /** True when the scan stopped early (limit reached or time budget exhausted)
   *  so the UI can prompt the admin to run again. */
  truncated: boolean;
  results: RecoveryFileResult[];
};

/** Has this Drive file already been recorded (processed or recovery)? */
export async function recoveryAlreadyLogged(
  familyId: string,
  driveFileId: string,
): Promise<boolean> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("drive_ingest_log")
    .select("status")
    .eq("family_id", familyId)
    .eq("drive_file_id", driveFileId)
    .maybeSingle();
  const status = data?.status as string | undefined;
  return (
    status === "processed" ||
    status === "processed_move_failed" ||
    status === "recovery_processed"
  );
}

/**
 * Look up an existing documents_registry row for this Drive file or hash.
 *
 * Hash matching is tightened with `file_size_bytes` so two clinically
 * different PDFs that happen to share a byte sequence (e.g. blank scanner
 * cover pages) are NOT silently merged. Drive-file-id match is exact and
 * does not need the extra guard.
 */
export async function findExistingDocument(
  familyId: string,
  driveFileId: string,
  contentHash: string,
  fileSizeBytes: number,
): Promise<{ id: string } | null> {
  const client = supabaseAdmin as any;

  const byFile = await client
    .from("documents_registry")
    .select("id")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .filter("metadata->>drive_file_id", "eq", driveFileId)
    .limit(1)
    .maybeSingle();
  if (byFile.data?.id) return { id: byFile.data.id as string };

  const byHash = await client
    .from("documents_registry")
    .select("id")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .eq("file_size_bytes", fileSizeBytes)
    .filter("metadata->>content_hash", "eq", contentHash)
    .limit(1)
    .maybeSingle();
  if (byHash.data?.id) return { id: byHash.data.id as string };

  return null;
}

async function recordRecoveryLog(input: {
  familyId: string;
  driveFileId: string;
  driveFileName: string;
  status: "recovery_processed" | "failed";
  documentId?: string | null;
  error?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const client = supabaseAdmin as any;
  await client.from("drive_ingest_log").upsert(
    {
      family_id: input.familyId,
      drive_file_id: input.driveFileId,
      drive_file_name: input.driveFileName,
      status: input.status,
      document_id: input.documentId ?? null,
      error: input.error ?? null,
      metadata: input.metadata ?? {},
      updated_at: new Date().toISOString(),
    },
    { onConflict: "family_id,drive_file_id" },
  );
}

/** Recovery: process a single file already living in the Processed folder. */
export async function recoverDriveFile(input: {
  familyId: string;
  file: DriveFile;
}): Promise<RecoveryFileResult> {
  const { familyId, file } = input;

  assertSandboxAllowed(familyId, "storage-upload");
  if (await recoveryAlreadyLogged(familyId, file.id)) {
    return { driveFileId: file.id, driveFileName: file.name, status: "skipped" };
  }

  try {
    const { bytes } = await downloadFile(file.id);
    const hash = sha256Hex(bytes);

    // Dedupe — reuse existing document if we recognise this file or its bytes.
    const existing = await findExistingDocument(familyId, file.id, hash, bytes.byteLength);

    let documentId: string;
    let docStatus: "new" | "reused";

    // Always extract: even reused docs may have measurements missing in
    // health_observations (the partial unique index makes re-inserts safe).
    const extracted = await extractWithGemini({ familyId, pdfBytes: bytes, fileName: file.name });

    if (existing) {
      documentId = existing.id;
      docStatus = "reused";
    } else {
      // Upload bytes once, then create the registry row.
      const storagePath = `${familyId}/drive_recovery/${hash}_${safeFilename(file.name)}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from(STORAGE_BUCKET)
        .upload(storagePath, bytes, {
          contentType: "application/pdf",
          upsert: true,
        });
      if (uploadError) throw new Error(`storage-upload-failed: ${uploadError.message}`);

      // Evaluate the gate purely for metadata visibility. We do NOT use
      // `allowFutureItems` here — recovery NEVER inserts future items.
      const thresholdMonths = await loadBackfillThresholdMonths(familyId);
      const gate = evaluateBackfillGate({
        documentDate: extracted.document_date,
        thresholdMonths,
      });

      const client = supabaseAdmin as any;
      const { data: docRow, error: docErr } = await client
        .from("documents_registry")
        .insert({
          family_id: familyId,
          title: extracted.suggested_title,
          document_type: extracted.document_type,
          document_date: extracted.document_date,
          storage_bucket: STORAGE_BUCKET,
          storage_path: storagePath,
          mime_type: "application/pdf",
          file_size_bytes: bytes.byteLength,
          metadata: {
            source: RECOVERY_SOURCE,
            drive_file_id: file.id,
            original_name: file.name,
            tags: extracted.tags,
            summary: extracted.summary,
            origin_label: extracted.origin_label ?? null,
            extraction_model: EXTRACTION_MODEL,
            content_hash: hash,
            backfill_mode: gate.isBackfill,
            backfill_age_months: gate.ageMonths,
            recovery_scan: true,
          },
        })
        .select("id")
        .single();
      if (docErr || !docRow) throw new Error(`doc-insert-failed: ${docErr?.message ?? "unknown"}`);
      documentId = docRow.id as string;
      docStatus = "new";
    }

    // Insert clinical measurements (idempotent via partial unique index).
    const measurementsInserted = await insertMeasurements({
      familyId,
      documentId,
      driveFileId: file.id,
      originLabel: extracted.origin_label ?? null,
      documentDate: extracted.document_date,
      measurements: extracted.measurements ?? [],
    });

    // STRICT GUARDRAIL: recovery NEVER inserts future_timeline_items, even
    // when the gate would allow them. Historical-only by design.

    await recordRecoveryLog({
      familyId,
      driveFileId: file.id,
      driveFileName: file.name,
      status: "recovery_processed",
      documentId,
      metadata: {
        dedupe: docStatus,
        measurements_inserted: measurementsInserted,
        origin_label: extracted.origin_label ?? null,
        document_type: extracted.document_type,
      },
    });

    return {
      driveFileId: file.id,
      driveFileName: file.name,
      status: docStatus,
      documentId,
      measurementsInserted,
    };
  } catch (err) {
    const message = (err as Error).message ?? String(err);
    console.error("[ocr-recovery] failed", file.id, message);
    await recordRecoveryLog({
      familyId,
      driveFileId: file.id,
      driveFileName: file.name,
      status: "failed",
      error: message.slice(0, 500),
    });
    return {
      driveFileId: file.id,
      driveFileName: file.name,
      status: "failed",
      error: message,
    };
  }
}

/** Soft-cap so a single hung Gemini/Drive call cannot stall the whole scan. */
const DEFAULT_PER_FILE_TIMEOUT_MS = 25_000;
/** Wall-clock budget for the whole scan so we don't exceed worker limits. */
const DEFAULT_BUDGET_MS = 45_000;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label}-timeout-${ms}ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Top-level entry: scan the family's Processed folder. */
export async function recoveryScanProcessedFolder(input: {
  familyId: string;
  limit?: number;
  perFileTimeoutMs?: number;
  budgetMs?: number;
}): Promise<RecoveryScanSummary> {
  const limit = input.limit ?? 25;
  const perFileTimeoutMs = input.perFileTimeoutMs ?? DEFAULT_PER_FILE_TIMEOUT_MS;
  const budgetMs = input.budgetMs ?? DEFAULT_BUDGET_MS;
  const client = supabaseAdmin as any;

  const { data: cfg, error } = await client
    .from("family_settings")
    .select("drive_processed_folder_id")
    .eq("family_id", input.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (error) throw new Error(`recovery-settings-read-failed: ${error.message}`);
  const processedFolderId = cfg?.drive_processed_folder_id as string | null | undefined;
  if (!processedFolderId) throw new Error("recovery-no-processed-folder");

  const files = await listFolderPdfs(processedFolderId);
  const startedAt = Date.now();

  const summary: RecoveryScanSummary = {
    scanned: 0,
    newDocs: 0,
    reusedDocs: 0,
    skipped: 0,
    failed: 0,
    measurementsInserted: 0,
    totalFound: files.length,
    remaining: 0,
    truncated: false,
    results: [],
  };

  const batch = files.slice(0, limit);
  // If the folder has more PDFs than this run's limit, mark truncated upfront
  // so the UI can prompt "Run again" even when no budget timeout fires.
  if (files.length > batch.length) summary.truncated = true;

  for (let i = 0; i < batch.length; i++) {
    // Budget check — leave headroom for the final log/return, so abort when
    // we've already burned the budget.
    if (Date.now() - startedAt >= budgetMs) {
      summary.truncated = true;
      break;
    }
    const file = batch[i];
    summary.scanned += 1;
    let r: RecoveryFileResult;
    try {
      r = await withTimeout(
        recoverDriveFile({ familyId: input.familyId, file }),
        perFileTimeoutMs,
        "recovery-file",
      );
    } catch (err) {
      const message = (err as Error).message ?? String(err);
      console.error("[ocr-recovery] file aborted by timeout/throw", file.id, message);
      r = {
        driveFileId: file.id,
        driveFileName: file.name,
        status: "failed",
        error: message,
      };
    }
    summary.results.push(r);
    if (r.status === "new") summary.newDocs += 1;
    else if (r.status === "reused") summary.reusedDocs += 1;
    else if (r.status === "skipped") summary.skipped += 1;
    else summary.failed += 1;
    summary.measurementsInserted += r.measurementsInserted ?? 0;
  }

  summary.remaining = Math.max(0, files.length - summary.scanned);
  if (summary.remaining === 0) summary.truncated = false;
  return summary;
}
