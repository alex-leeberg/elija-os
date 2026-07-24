#!/usr/bin/env -S bun run
/**
 * Elija OS — Disaster Recovery: restore from R2 NDJSON backup.
 *
 * Reads a weekly backup produced by `/api/public/cron/backup-db` (gzipped
 * NDJSON, one file per `public.<table>` + `auth/users.ndjson.gz`) and bulk-
 * inserts the rows into a fresh Supabase project whose schema has already
 * been restored by replaying `supabase/migrations/`.
 *
 * Prereqs:
 *   1. New Supabase project up; schema migrated (see DR §2.2 path C).
 *   2. AWS S3-compatible CLI (`aws`) configured with R2 credentials, OR run
 *      with `--use-fetch` to use this script's built-in SigV4 download.
 *   3. `bun` >= 1.0 on the operator's machine.
 *
 * Env vars required:
 *   NEW_SUPABASE_URL              e.g. https://xxxxx.supabase.co
 *   NEW_SUPABASE_SERVICE_ROLE_KEY service-role key of the NEW project
 *   R2_ACCOUNT_ID                 (only for --use-fetch mode)
 *   R2_BUCKET                     (only for --use-fetch mode)
 *   R2_ACCESS_KEY_ID              (only for --use-fetch mode)
 *   R2_SECRET_ACCESS_KEY          (only for --use-fetch mode)
 *
 * Usage:
 *   # 1) Download a snapshot prefix locally (recommended)
 *   aws s3 sync s3://$R2_BUCKET/weekly/2026/05/12/20260512T030000Z/ \
 *       ./restore-snapshot \
 *       --endpoint-url https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com
 *
 *   # 2) Restore
 *   bun scripts/restore-from-r2.ts ./restore-snapshot
 *
 * Order of operations:
 *   - Read `_manifest.json`, restore tables in alphabetic order.
 *   - For each table: stream-decompress, parse NDJSON, batch upsert in 500-row
 *     chunks via PostgREST.
 *   - `auth.users` is restored separately via `auth.admin.createUser` so
 *     password-less accounts get re-provisioned (caregivers re-set passwords
 *     on first login). Existing emails are skipped.
 *
 * Safety:
 *   - Refuses to run unless --confirm is passed (prevents accidental wipes).
 *   - Skips its own backup-engine internal tables (none today, but listed in
 *     SKIP_TABLES below if needed).
 */

import { gunzipSync } from "node:zlib";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const snapshotDir = args.find((a) => !a.startsWith("--"));
const confirmed = args.includes("--confirm");
const dryRun = args.includes("--dry-run");

if (!snapshotDir) {
  console.error("Usage: bun scripts/restore-from-r2.ts <snapshot-dir> --confirm [--dry-run]");
  process.exit(1);
}
if (!confirmed && !dryRun) {
  console.error("Refusing to run without --confirm (or --dry-run for inspection).");
  process.exit(1);
}

const url = process.env.NEW_SUPABASE_URL;
const key = process.env.NEW_SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEW_SUPABASE_URL and NEW_SUPABASE_SERVICE_ROLE_KEY env vars.");
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Tables to never restore (system / regenerated automatically).
const SKIP_TABLES = new Set<string>([
  // Day-index rollups regenerate from base tables via triggers — skip to avoid
  // double-counting until the source rows are loaded; the rollup trigger will
  // re-fire on insert.
  "day_index",
  "health_observations_minute",
  "health_observations_daily",
]);

const BATCH = 500;

interface ManifestEntry {
  table: string;
  rows: number;
  bytes: number;
  key: string;
}
interface Manifest {
  kind: string;
  version: number;
  tables: ManifestEntry[];
  failures: ManifestEntry[];
}

const manifestPath = join(snapshotDir, "_manifest.json");
if (!existsSync(manifestPath)) {
  console.error(`No _manifest.json in ${snapshotDir}. Wrong directory?`);
  process.exit(1);
}
const manifest: Manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
if (manifest.kind !== "elija-db-backup") {
  console.error(`Manifest kind=${manifest.kind} — not an Elija DB backup.`);
  process.exit(1);
}

console.log(
  `Snapshot has ${manifest.tables.length} table dumps, ${manifest.failures.length} failures recorded.`,
);
if (manifest.failures.length > 0) {
  console.warn("Backup-time failures (these tables WILL NOT be restored):");
  for (const f of manifest.failures) console.warn(`  - ${f.table}`);
}

function readNdjsonGz(filePath: string): unknown[] {
  const gz = readFileSync(filePath);
  const raw = gunzipSync(gz).toString("utf-8");
  const out: unknown[] = [];
  for (const line of raw.split("\n")) {
    if (!line) continue;
    out.push(JSON.parse(line));
  }
  return out;
}

/**
 * Per-table upsert conflict resolution. Must mirror the backup engine's
 * Strategy registry (src/server/backupStrategy.ts) — tables paginated by a
 * non-`id` column need their conflict target updated accordingly, and the
 * no-PK ephemeral table is restored insert-ignore against its unique index.
 */
type UpsertSpec =
  | { mode: "upsert"; onConflict: string; ignoreDuplicates?: boolean }
  | { mode: "insert-ignore" };

const UPSERT_OVERRIDES: Record<string, UpsertSpec> = {
  dev_test_credentials: { mode: "upsert", onConflict: "email" },
  daily_reminder_state: {
    mode: "upsert",
    onConflict: "family_id,target_date,level,channel,recipient_user_id",
    ignoreDuplicates: true,
  },
};
const DEFAULT_UPSERT: UpsertSpec = { mode: "upsert", onConflict: "id" };

async function restoreTable(table: string, filePath: string): Promise<void> {
  if (SKIP_TABLES.has(table)) {
    console.log(`  ↳ skip (rebuilt by triggers): ${table}`);
    return;
  }
  if (!existsSync(filePath)) {
    console.warn(`  ↳ MISSING file for ${table}: ${filePath}`);
    return;
  }
  const rows = readNdjsonGz(filePath);
  if (rows.length === 0) {
    console.log(`  ↳ ${table}: empty`);
    return;
  }
  if (dryRun) {
    console.log(`  ↳ [dry-run] would insert ${rows.length} rows into ${table}`);
    return;
  }
  const spec = UPSERT_OVERRIDES[table] ?? DEFAULT_UPSERT;
  let done = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    const { error } =
      spec.mode === "insert-ignore"
        ? await supabase.from(table).insert(chunk as never)
        : await supabase
            .from(table)
            .upsert(chunk as never, {
              onConflict: spec.onConflict,
              ignoreDuplicates: spec.ignoreDuplicates ?? false,
            });
    if (error) {
      // Tolerate duplicate-key noise when the spec asked for ignore semantics.
      if (
        spec.mode === "upsert" &&
        spec.ignoreDuplicates &&
        /duplicate key|already exists/i.test(error.message)
      ) {
        done += chunk.length;
        continue;
      }
      console.error(`  ✗ ${table} batch @ ${i}: ${error.message}`);
      throw error;
    }
    done += chunk.length;
  }
  console.log(`  ✓ ${table}: ${done} rows`);
}


async function restoreAuthUsers(): Promise<void> {
  const filePath = join(snapshotDir!, "db", "auth", "users.ndjson.gz");
  if (!existsSync(filePath)) {
    console.warn("  ↳ No auth/users.ndjson.gz — caregivers will need to re-sign-up.");
    return;
  }
  const users = readNdjsonGz(filePath) as Array<{
    id: string;
    email?: string;
    phone?: string;
    user_metadata?: Record<string, unknown>;
    app_metadata?: Record<string, unknown>;
    email_confirmed_at?: string | null;
  }>;
  console.log(`Restoring ${users.length} auth.users…`);
  let created = 0,
    skipped = 0;
  for (const u of users) {
    if (!u.email) {
      skipped++;
      continue;
    }
    if (dryRun) {
      created++;
      continue;
    }
    const { error } = await supabase.auth.admin.createUser({
      email: u.email,
      phone: u.phone ?? undefined,
      email_confirm: !!u.email_confirmed_at,
      user_metadata: u.user_metadata ?? {},
      app_metadata: u.app_metadata ?? {},
      // Force password-reset flow: do NOT set a password.
    });
    if (error && !/already registered|exists/i.test(error.message)) {
      console.error(`  ✗ ${u.email}: ${error.message}`);
    } else if (error) {
      skipped++;
    } else {
      created++;
    }
  }
  console.log(`  ✓ auth.users: created=${created} skipped=${skipped}`);
  console.warn(
    "  ⚠ user_id values WILL DIFFER from the original. Re-map public.user_roles.user_id by email — see DR §10.3.",
  );
}

async function main() {
  const dbDir = join(snapshotDir!, "db");
  if (!existsSync(dbDir)) {
    console.error(`No db/ subdir in snapshot. Did you sync the full prefix?`);
    process.exit(1);
  }

  // Restore public tables in manifest order (alphabetic from the dump).
  console.log(`\nRestoring public.* tables to ${url}…`);
  for (const t of manifest.tables) {
    if (t.table === "auth.users") continue;
    const filePath = join(snapshotDir!, "db", "public", `${t.table}.ndjson.gz`);
    try {
      await restoreTable(t.table, filePath);
    } catch {
      console.error(`Aborting at ${t.table}. Fix and re-run (script is idempotent).`);
      process.exit(2);
    }
  }

  // Then auth.users
  console.log(`\nRestoring auth users…`);
  await restoreAuthUsers();

  console.log(
    `\nDone. Next steps (DR §10):
  1. Re-run any rollup scripts you skipped (day_index will rebuild on next write).
  2. Re-map user_roles.user_id by email if any caregivers got new auth IDs.
  3. Restore Storage objects: see DR §10.4.
  4. Re-arm pg_cron jobs: see DR §4.`,
  );
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
