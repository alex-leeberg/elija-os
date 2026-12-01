/**
 * Wave 2 — GDPR Art. 15 (right of access / data portability) and
 * Art. 17 (right to erasure) engine.
 *
 * Export
 * ------
 * Reuses the DR backup engine's `Strategy` registry + keyset pagination
 * (`src/server/backupStrategy.ts`) so the two dump paths can never drift:
 * a table that is keyset-paginated for the weekly R2 backup is paginated
 * the exact same way here. The only difference is the tenant filter —
 * every query is `.eq("family_id", familyId)`, derived server-side from the
 * verified session, never from client input.
 *
 * Output is a ZIP of machine-readable JSON (one file per table + a manifest),
 * dropped into the private `gdpr-exports` bucket and handed back as a signed
 * URL valid for 7 days.
 *
 * Erasure
 * -------
 * The immediate action is a tenant-wide soft delete via the SQL function
 * `public.gdpr_soft_delete_family()` (one statement per table, inside one
 * transaction). The hard purge runs 30 days later from
 * `/api/public/cron/gdpr-purge` → `public.gdpr_purge_expired_families()`,
 * which is the single ALLOW-HARD-DELETE site in the entire codebase.
 */
import { zipSync, strToU8 } from "fflate";

import { assertSandboxAllowed } from "@/server/demoSandbox.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { resolveStrategy } from "./backupStrategy";
import {
  decryptTargetFor,
  MISSING_KEY_NOTE,
  rowNeedsDecryption,
  stripCipherColumns,
} from "./gdprExportRedaction";
import {
  assertFamilyPrefix,
  isExpiredExportObject,
  partitionPurgeablePaths,
  EXPORT_RETENTION_DAYS,
  FAMILY_PREFIXED_BUCKETS,
} from "./gdprRetention";
import {
  isPiiEncryptionConfigured,
  readEncryptedClinicalNotes,
  readEncryptedEmergencyContact,
  readEncryptedParentPhone,
} from "./pii.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const PAGE = 1000;
const EXPORT_BUCKET = "gdpr-exports";
const SIGNED_URL_TTL_SECONDS = EXPORT_RETENTION_DAYS * 24 * 60 * 60;
const STORAGE_PAGE = 100;


export type GdprExportTableSummary = {
  table: string;
  rows: number;
  skipped?: string;
};

export type GdprExportResult = {
  ok: true;
  fileName: string;
  storagePath: string;
  downloadUrl: string;
  expiresAt: string;
  bytes: number;
  totalRows: number;
  tables: GdprExportTableSummary[];
  generatedAt: string;
};

export type GdprErasureResult = {
  ok: true;
  familyId: string;
  rowsSoftDeleted: number;
  requestedAt: string;
  purgeAfter: string;
};

export type GdprCancelResult = {
  ok: true;
  familyId: string;
  rowsRestored: number;
  cancelledAt: string;
};

/** Grace-period state of the caller's family — drives the Settings banner. */
export type GdprErasureStatus = {
  familyId: string;
  erasureRequestedAt: string | null;
  purgeAfter: string | null;
  purgedAt: string | null;
  /** `refund | cancellation | self_service` — null when nothing is pending. */
  offboardingReason: string | null;
};

export const ERASURE_GRACE_DAYS = 30;


// eslint-disable-next-line @typescript-eslint/no-explicit-any
const anyAdmin = supabaseAdmin as any;

/** Every public base table carrying a `family_id` column (SQL-side source of truth). */
async function listFamilyScopedTables(): Promise<string[]> {
  const { data, error } = await anyAdmin.rpc("gdpr_family_tables");
  if (error) throw new Error(`gdpr_family_tables: ${error.message}`);
  return ((data ?? []) as Array<{ table_name: string }>).map((r) => r.table_name);
}

/** Keyset / full pagination for one table, hard-scoped to a single family. */
async function fetchFamilyRows(
  table: string,
  familyId: string,
): Promise<{ rows: unknown[]; skipped?: string }> {
  const strategy = resolveStrategy(table);

  if (strategy.kind === "skip") {
    return { rows: [], skipped: strategy.reason };
  }

  if (strategy.kind === "full") {
    const { data, error } = await anyAdmin.from(table).select("*").eq("family_id", familyId);
    if (error) throw new Error(`gdpr full ${table}: ${error.message}`);
    return { rows: (data ?? []) as unknown[] };
  }

  const rows: unknown[] = [];
  let cursor: string | number | null = null;
  for (;;) {
    let query = anyAdmin
      .from(table)
      .select("*")
      .eq("family_id", familyId)
      .order(strategy.column, { ascending: true })
      .limit(PAGE);
    if (cursor !== null) query = query.gt(strategy.column, cursor);
    const { data, error } = await query;
    if (error) throw new Error(`gdpr keyset ${table}@${String(cursor)}: ${error.message}`);
    const page = (data ?? []) as Array<Record<string, unknown>>;
    if (page.length === 0) break;
    rows.push(...page);
    const next = page[page.length - 1]?.[strategy.column];
    if (next === null || next === undefined) break;
    cursor = next as string | number;
    if (page.length < PAGE) break;
  }
  return { rows };
}

/** Which `pii_get_*` accessor serves which table. */
const PII_READERS: Record<string, (id: string) => Promise<string | null>> = {
  documents_registry: readEncryptedClinicalNotes,
  caregiver_profiles: readEncryptedEmergencyContact,
  parent_phone_links: readEncryptedParentPhone,
};

/**
 * Art. 15 intelligibility pass — GDPR EXPORT ONLY.
 *
 * Strips ciphertext / blind-index columns and re-adds the decrypted value
 * under a readable key. The R2 disaster-recovery mirror deliberately does
 * NOT go through here: backups stay ciphertext.
 */
export async function decryptForExport(
  table: string,
  rows: unknown[],
): Promise<{ rows: unknown[]; decrypted: number; skippedNoKey: boolean }> {
  const target = decryptTargetFor(table);
  const typed = rows as Array<Record<string, unknown>>;

  if (!target) {
    return { rows: typed.map(stripCipherColumns), decrypted: 0, skippedNoKey: false };
  }

  const canDecrypt = isPiiEncryptionConfigured();
  const reader = PII_READERS[table];
  let decrypted = 0;
  let skippedNoKey = false;

  const out: Array<Record<string, unknown>> = [];
  for (const row of typed) {
    const clean = stripCipherColumns(row);
    if (rowNeedsDecryption(row, target)) {
      if (!canDecrypt || !reader) {
        skippedNoKey = true;
      } else {
        const id = row[target.idColumn];
        try {
          const value = typeof id === "string" ? await reader(id) : null;
          if (value !== null) {
            clean[target.plaintextKey] = value;
            decrypted += 1;
          }
        } catch {
          // A single unreadable field must not sink the whole export.
          skippedNoKey = true;
        }
      }
    }
    out.push(clean);
  }

  return { rows: out, decrypted, skippedNoKey };
}

/**
 * Build + store the full data export for the caller's family.
 * Caller must be an admin or caregiver of that family.
 */
export async function exportFamilyData(accessToken: string): Promise<GdprExportResult> {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSandboxAllowed(admin.familyId, "gdpr-erasure");
  assertSandboxAllowed(admin.familyId, "account-delete");
  if (admin.role !== "admin" && admin.role !== "caregiver") {
    throw new Error("caregiver-role-required");
  }

  const familyId = admin.familyId;
  const generatedAt = new Date().toISOString();
  const tables = await listFamilyScopedTables();

  const files: Record<string, Uint8Array> = {};
  const summaries: GdprExportTableSummary[] = [];
  let totalRows = 0;

  const { data: family } = await supabaseAdmin
    .from("families")
    .select("*")
    .eq("id", familyId)
    .maybeSingle();
  if (family) {
    files["tables/families.json"] = strToU8(JSON.stringify([family], null, 2));
    summaries.push({ table: "families", rows: 1 });
    totalRows += 1;
  }

  let decryptedFields = 0;
  let anyMissingKey = false;

  for (const table of tables) {
    const { rows, skipped } = await fetchFamilyRows(table, familyId);
    summaries.push({ table, rows: rows.length, skipped });
    if (skipped) continue;
    totalRows += rows.length;
    const pass = await decryptForExport(table, rows);
    decryptedFields += pass.decrypted;
    anyMissingKey = anyMissingKey || pass.skippedNoKey;
    files[`tables/${table}.json`] = strToU8(JSON.stringify(pass.rows, null, 2));
  }

  const manifest = {
    format: "elija-os.gdpr-export.v1",
    article: "GDPR Art. 15 / Art. 20 — right of access and data portability",
    generatedAt,
    familyId,
    requestedBy: { id: admin.userId, email: admin.email, role: admin.role },
    totalRows,
    tables: summaries,
    encryptedFieldsDecrypted: decryptedFields,
    notes:
      "One JSON file per table under tables/. Rows are verbatim database records scoped to this family. " +
      "Derived rollup tables are regenerated from their source tables and are therefore listed as skipped. " +
      "Encrypted fields are decrypted into readable keys (clinical_notes, emergency_contact, phone_e164); " +
      "raw ciphertext and blind-index columns are omitted." +
      (anyMissingKey ? ` ${MISSING_KEY_NOTE}` : ""),
  };

  files["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));

  const zipped = zipSync(files, { level: 6 });
  const fileName = `elija-os-export-${generatedAt.slice(0, 10)}-${generatedAt.slice(11, 19).replace(/:/g, "")}.zip`;
  const storagePath = `${familyId}/${fileName}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from(EXPORT_BUCKET)
    .upload(storagePath, zipped, {
      contentType: "application/zip",
      upsert: true,
    });
  if (uploadError) throw new Error(`gdpr-export-upload-failed: ${uploadError.message}`);

  const { data: signed, error: signError } = await supabaseAdmin.storage
    .from(EXPORT_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
  if (signError || !signed?.signedUrl) {
    throw new Error(`gdpr-export-sign-failed: ${signError?.message ?? "no-url"}`);
  }

  await anyAdmin.from("audit_events").insert({
    family_id: familyId,
    actor_user_id: admin.userId,
    action: "gdpr_export_generated",
    entity_table: "families",
    entity_id: familyId,
    metadata: { storagePath, totalRows, bytes: zipped.byteLength },
  });

  return {
    ok: true,
    fileName,
    storagePath,
    downloadUrl: signed.signedUrl,
    expiresAt: new Date(Date.now() + SIGNED_URL_TTL_SECONDS * 1000).toISOString(),
    bytes: zipped.byteLength,
    totalRows,
    tables: summaries,
    generatedAt,
  };
}

/**
 * Art. 17 — request erasure of the whole family account.
 *
 * Scheduling only: the account stays fully usable and readable for the whole
 * grace window, which is the point — we ask the parent to export their data,
 * so they must still be able to reach it. Row-level destruction happens once,
 * at purge time, {@link ERASURE_GRACE_DAYS} days later via the gdpr-purge cron.
 */
export async function requestFamilyErasure(accessToken: string): Promise<GdprErasureResult> {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSandboxAllowed(admin.familyId, "gdpr-erasure");
  if (!admin.isSuperAdmin) throw new Error("super-admin-required");
  const { isProtectedFamily } = await import("@elija-os/core/billing/protectedFamilies");
  if (isProtectedFamily(admin.familyId)) throw new Error("protected-family");

  const { data, error } = await anyAdmin.rpc("gdpr_schedule_erasure", {
    _family_id: admin.familyId,
    _actor: admin.userId,
    _reason: "self_service",
  });
  if (error) throw new Error(`gdpr-erasure-failed: ${error.message}`);

  const requestedAt = data ? new Date(data as string) : new Date();
  return {
    ok: true,
    familyId: admin.familyId,
    rowsSoftDeleted: 0,
    requestedAt: requestedAt.toISOString(),
    purgeAfter: new Date(

      requestedAt.getTime() + ERASURE_GRACE_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString(),
  };
}

/**
 * Art. 17 — undo a pending erasure inside the grace window.
 * Restores exactly the rows that the erasure stamped; anything soft-deleted
 * before or after the request stays deleted. Once the purge has run there is
 * nothing left to restore and the SQL function refuses.
 */
export async function cancelFamilyErasure(accessToken: string): Promise<GdprCancelResult> {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSandboxAllowed(admin.familyId, "gdpr-erasure");
  if (!admin.isSuperAdmin) throw new Error("super-admin-required");

  const { data, error } = await anyAdmin.rpc("gdpr_cancel_erasure", {
    _family_id: admin.familyId,
    _actor: admin.userId,
  });
  if (error) throw new Error(`gdpr-cancel-failed: ${error.message}`);

  // The account is healthy again — drop the churn label so no banner lingers.
  await anyAdmin
    .from("families")
    .update({ offboarding_reason: null })
    .eq("id", admin.familyId);



  return {
    ok: true,
    familyId: admin.familyId,
    rowsRestored: typeof data === "number" ? data : 0,
    cancelledAt: new Date().toISOString(),
  };
}

/** Read the grace-period state so the UI can show the countdown + undo. */
export async function getFamilyErasureStatus(accessToken: string): Promise<GdprErasureStatus> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data, error } = await anyAdmin
    .from("families")
    .select("id, erasure_requested_at, purged_at, offboarding_reason")
    .eq("id", admin.familyId)
    .maybeSingle();
  if (error) throw new Error(`gdpr-status-failed: ${error.message}`);

  const requestedAt: string | null = data?.erasure_requested_at ?? null;
  return {
    familyId: admin.familyId,
    erasureRequestedAt: requestedAt,
    purgeAfter: requestedAt
      ? new Date(
          new Date(requestedAt).getTime() + ERASURE_GRACE_DAYS * 24 * 60 * 60 * 1000,
        ).toISOString()
      : null,
    purgedAt: data?.purged_at ?? null,
    offboardingReason: requestedAt ? (data?.offboarding_reason ?? null) : null,
  };
}

/* ─────────────────────────────────────────────────────────────────────────
 * Storage destruction — reachable ONLY from the purge codepath below.
 * Nothing else in the codebase may call these helpers.
 * ───────────────────────────────────────────────────────────────────────── */

/** Recursively collect every object path under `prefix` in one bucket. */
async function listAllObjectPaths(bucket: string, prefix: string): Promise<string[]> {
  const paths: string[] = [];
  const queue: string[] = [prefix];

  while (queue.length > 0) {
    const dir = queue.shift()!;
    let offset = 0;
    for (;;) {
      const { data, error } = await supabaseAdmin.storage
        .from(bucket)
        .list(dir, { limit: STORAGE_PAGE, offset });
      if (error) throw new Error(`gdpr-storage-list ${bucket}/${dir}: ${error.message}`);
      const entries = data ?? [];
      for (const entry of entries) {
        const full = `${dir}/${entry.name}`;
        // Supabase marks folders with a null id (they are synthetic prefixes).
        if (entry.id === null) queue.push(full);
        else paths.push(full);
      }
      if (entries.length < STORAGE_PAGE) break;
      offset += STORAGE_PAGE;
    }
  }

  return paths;
}

/**
 * Which of these symbol objects are still referenced by ANOTHER family's
 * non-deleted asset row? Those are Theme Store forks pointing at shared bytes
 * and must survive the purge (see `partitionPurgeablePaths`).
 */
async function retainedSymbolPaths(familyId: string, paths: string[]): Promise<string[]> {
  const retained = new Set<string>();
  for (let i = 0; i < paths.length; i += STORAGE_PAGE) {
    const chunk = paths.slice(i, i + STORAGE_PAGE);
    const { data, error } = await anyAdmin
      .from("symbol_assets")
      .select("storage_path")
      .in("storage_path", chunk)
      .neq("family_id", familyId)
      .eq("is_deleted", false);
    if (error) throw new Error(`gdpr-symbol-retention: ${error.message}`);
    for (const row of (data ?? []) as Array<{ storage_path: string | null }>) {
      if (row.storage_path) retained.add(row.storage_path);
    }
  }
  return Array.from(retained);
}

/** Hard-delete every stored object belonging to one family, across all buckets. */
async function purgeFamilyStorage(familyId: string): Promise<number> {
  const prefix = assertFamilyPrefix(familyId);
  let deleted = 0;

  for (const bucket of FAMILY_PREFIXED_BUCKETS) {
    const allPaths = await listAllObjectPaths(bucket, prefix);
    const paths =
      bucket === "symbol-assets"
        ? partitionPurgeablePaths(allPaths, await retainedSymbolPaths(familyId, allPaths)).purge
        : allPaths;
    for (let i = 0; i < paths.length; i += STORAGE_PAGE) {
      const chunk = paths.slice(i, i + STORAGE_PAGE);
      // ALLOW-HARD-DELETE: gdpr-erasure (storage objects)
      const { error } = await supabaseAdmin.storage.from(bucket).remove(chunk);
      if (error) throw new Error(`gdpr-storage-remove ${bucket}: ${error.message}`);
      deleted += chunk.length;
    }
  }

  return deleted;
}

/**
 * Theme Store hygiene for an erased tenant: their community sets stop being
 * installable, and reports they filed are dropped (`symbol_set_reports` is
 * keyed on `reporter_family_id`, so the generic `family_id` purge sweep in SQL
 * does not reach it).
 */
async function purgeFamilyThemeStoreFootprint(familyId: string): Promise<void> {
  const { error: setErr } = await anyAdmin
    .from("symbol_sets")
    .update({ visibility: "private", moderation_state: "archived", published_at: null })
    .eq("family_id", familyId)
    .in("visibility", ["official", "community"]);
  if (setErr) console.error("gdpr-theme-store-demote failed:", setErr.message);

  // ALLOW-HARD-DELETE: gdpr-erasure (reporter-owned moderation reports)
  const { error: reportErr } = await anyAdmin
    .from("symbol_set_reports")
    .delete()
    .eq("reporter_family_id", familyId);
  if (reportErr) console.error("gdpr-theme-store-reports failed:", reportErr.message);
}


/**
 * Retention sweep — export bundles are a full plaintext dump of one family,
 * so they must not outlive their signed URL.
 */
async function sweepExpiredExportBundles(now = new Date()): Promise<number> {
  const { data: families, error } = await supabaseAdmin.storage
    .from(EXPORT_BUCKET)
    .list("", { limit: 1000 });
  if (error) throw new Error(`gdpr-export-sweep-list: ${error.message}`);

  let removed = 0;
  for (const folder of families ?? []) {
    if (folder.id !== null) continue; // stray file at the bucket root
    let offset = 0;
    const expired: string[] = [];
    for (;;) {
      const { data, error: listErr } = await supabaseAdmin.storage
        .from(EXPORT_BUCKET)
        .list(folder.name, { limit: STORAGE_PAGE, offset });
      if (listErr) throw new Error(`gdpr-export-sweep ${folder.name}: ${listErr.message}`);
      const entries = data ?? [];
      for (const entry of entries) {
        if (entry.id === null) continue;
        if (isExpiredExportObject(entry, now)) expired.push(`${folder.name}/${entry.name}`);
      }
      if (entries.length < STORAGE_PAGE) break;
      offset += STORAGE_PAGE;
    }
    for (let i = 0; i < expired.length; i += STORAGE_PAGE) {
      const chunk = expired.slice(i, i + STORAGE_PAGE);
      // ALLOW-HARD-DELETE: gdpr-export-retention
      const { error: rmErr } = await supabaseAdmin.storage.from(EXPORT_BUCKET).remove(chunk);
      if (rmErr) throw new Error(`gdpr-export-sweep-remove: ${rmErr.message}`);
      removed += chunk.length;
    }
  }
  return removed;
}

export type GdprPurgeResult = {
  familiesPurged: number;
  rowsPurged: number;
  graceDays: number;
  objectsPurged: number;
  exportsSwept: number;
  telemetryPruned: { runsPruned: number; rcaPruned: number } | null;
  details?: Array<{ familyId: string; rows: number }>;
};

/**
 * Agent telemetry retention — piggybacks on the daily purge slot so the fleet
 * keeps exactly one destructive cron job. `agent_goal_runs` grows by millions
 * of rows a month and is pure internal telemetry: no other table references
 * it, so nothing cascades. Failed runs are always kept.
 */
async function pruneAgentTelemetry(): Promise<{ runsPruned: number; rcaPruned: number } | null> {
  const { data, error } = await anyAdmin.rpc("prune_agent_telemetry", {
    _run_days: 14,
    _rca_days: 30,
  });
  if (error) {
    // Retention is maintenance, never a reason to fail a GDPR purge run.
    console.error("prune_agent_telemetry failed:", error.message);
    return null;
  }
  const row = (data ?? {}) as { runsPruned?: number; rcaPruned?: number };
  return { runsPruned: Number(row.runsPruned ?? 0), rcaPruned: Number(row.rcaPruned ?? 0) };
}

/**
 * Cron entry point — purge families whose grace period has expired.
 *
 * Order matters: the candidate ids are resolved *before* the SQL purge runs,
 * because the purge clears the rows that identify them. Storage is destroyed
 * after the rows are gone, so a failure mid-way leaves orphaned objects that
 * the next run picks up again (the family keeps its `purged_at` tombstone and
 * we re-sweep its prefix), never the other way round.
 */
export async function purgeExpiredFamilies(
  graceDays = ERASURE_GRACE_DAYS,
): Promise<GdprPurgeResult> {
  const cutoff = new Date(Date.now() - graceDays * 24 * 60 * 60 * 1000).toISOString();
  const { data: candidates, error: candErr } = await anyAdmin
    .from("families")
    .select("id")
    .not("erasure_requested_at", "is", null)
    .is("purged_at", null)
    .lt("erasure_requested_at", cutoff);
  if (candErr) throw new Error(`gdpr-purge-candidates-failed: ${candErr.message}`);
  const familyIds = ((candidates ?? []) as Array<{ id: string }>).map((r) => r.id);

  const { data, error } = await anyAdmin.rpc("gdpr_purge_expired_families", {
    _grace_days: graceDays,
  });
  if (error) throw new Error(`gdpr-purge-failed: ${error.message}`);

  let objectsPurged = 0;
  for (const familyId of familyIds) {
    await purgeFamilyThemeStoreFootprint(familyId);
    objectsPurged += await purgeFamilyStorage(familyId);
  }

  const exportsSwept = await sweepExpiredExportBundles();

  const sql = (data ?? { familiesPurged: 0, rowsPurged: 0, graceDays }) as {
    familiesPurged: number;
    rowsPurged: number;
    graceDays: number;
    details?: Array<{ familyId: string; rows: number }>;
  };
  return { ...sql, objectsPurged, exportsSwept, telemetryPruned: await pruneAgentTelemetry() };
}

