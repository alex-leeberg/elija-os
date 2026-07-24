/**
 * Audit follow-up — "Retry failed moves" utility.
 *
 * Re-attempts the Drive PATCH move for every `drive_ingest_log` row stuck in
 * `processed_move_failed`. Used after the PO re-authorizes the Google Drive
 * connector with the broader `drive` scope, so the previously stuck inbox
 * files finally land in the Processed folder without re-running OCR.
 *
 * Guardrails:
 *  - Never re-extracts content. The document already exists in
 *    `documents_registry`; we only fix the Drive-side housekeeping.
 *  - Per-file try/catch — one stubborn file does not block the others.
 *  - On success: flips the log row to `status='processed'`, clears `error`
 *    and `metadata.move_*` so the amber UI banner disappears organically.
 *  - On failure: refreshes `error` / `metadata.move_http_status` so the next
 *    UI render reflects the latest reason.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { moveAndRenameFile, DriveMoveError } from "./driveClient.server";

export type RetryMoveResult = {
  driveFileId: string;
  driveFileName: string | null;
  status: "moved" | "still_failing" | "skipped";
  error?: string;
  httpStatus?: number;
};

export type RetryMovesSummary = {
  attempted: number;
  succeeded: number;
  stillFailing: number;
  skipped: number;
  results: RetryMoveResult[];
};

const DEFAULT_PER_FILE_TIMEOUT_MS = 15_000;
const DEFAULT_BUDGET_MS = 45_000;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label}-timeout-${ms}ms`)), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

export async function retryFailedDriveMoves(input: {
  familyId: string;
  limit?: number;
  perFileTimeoutMs?: number;
  budgetMs?: number;
}): Promise<RetryMovesSummary> {
  const limit = input.limit ?? 50;
  const perFileTimeoutMs = input.perFileTimeoutMs ?? DEFAULT_PER_FILE_TIMEOUT_MS;
  const budgetMs = input.budgetMs ?? DEFAULT_BUDGET_MS;
  const client = supabaseAdmin as any;

  // Load the family's current inbox + processed folder ids — the move target
  // could have changed since the row was first logged.
  const { data: settings } = await client
    .from("family_settings")
    .select("drive_inbox_folder_id, drive_processed_folder_id")
    .eq("family_id", input.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  const inboxFolderId = settings?.drive_inbox_folder_id as string | null | undefined;
  const processedFolderId = settings?.drive_processed_folder_id as string | null | undefined;
  if (!inboxFolderId || !processedFolderId) {
    throw new Error("retry-moves-missing-folder-config");
  }

  const { data: rows } = await client
    .from("drive_ingest_log")
    .select("drive_file_id, drive_file_name, metadata")
    .eq("family_id", input.familyId)
    .eq("status", "processed_move_failed")
    .limit(limit);

  const failedRows = (rows ?? []) as Array<{
    drive_file_id: string;
    drive_file_name: string | null;
    metadata: Record<string, unknown> | null;
  }>;

  const summary: RetryMovesSummary = {
    attempted: 0,
    succeeded: 0,
    stillFailing: 0,
    skipped: 0,
    results: [],
  };

  const startedAt = Date.now();

  for (const row of failedRows) {
    if (Date.now() - startedAt >= budgetMs) {
      summary.skipped += failedRows.length - summary.attempted;
      break;
    }
    summary.attempted += 1;
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    const renameTo =
      typeof meta.renamed_to === "string" && meta.renamed_to.length > 0
        ? (meta.renamed_to as string)
        : undefined;

    try {
      await withTimeout(
        moveAndRenameFile({
          fileId: row.drive_file_id,
          fromFolderId: inboxFolderId,
          toFolderId: processedFolderId,
          newName: renameTo,
        }),
        perFileTimeoutMs,
        "retry-move",
      );

      // Success — clear the error state.
      const cleanedMeta = { ...meta };
      delete cleanedMeta.move_error;
      delete cleanedMeta.move_http_status;
      delete cleanedMeta.move_stage;
      delete cleanedMeta.move_error_code;
      cleanedMeta.move_retried_at = new Date().toISOString();

      await client
        .from("drive_ingest_log")
        .update({
          status: "processed",
          error: null,
          metadata: cleanedMeta,
          updated_at: new Date().toISOString(),
        })
        .eq("family_id", input.familyId)
        .eq("drive_file_id", row.drive_file_id);

      summary.succeeded += 1;
      summary.results.push({
        driveFileId: row.drive_file_id,
        driveFileName: row.drive_file_name,
        status: "moved",
      });
    } catch (err) {
      const message = (err as Error).message ?? String(err);
      const httpStatus =
        err instanceof DriveMoveError ? err.httpStatus ?? null : null;
      const stage = err instanceof DriveMoveError ? err.stage : null;

      const updatedMeta = {
        ...meta,
        move_error: message,
        move_http_status: httpStatus,
        move_stage: stage,
        move_error_code:
          httpStatus === 403 ? "scope_blocked" : "move_failed",
        move_retried_at: new Date().toISOString(),
      };

      await client
        .from("drive_ingest_log")
        .update({
          error: message.slice(0, 500),
          metadata: updatedMeta,
          updated_at: new Date().toISOString(),
        })
        .eq("family_id", input.familyId)
        .eq("drive_file_id", row.drive_file_id);

      summary.stillFailing += 1;
      summary.results.push({
        driveFileId: row.drive_file_id,
        driveFileName: row.drive_file_name,
        status: "still_failing",
        error: message,
        httpStatus: httpStatus ?? undefined,
      });
    }
  }

  return summary;
}
