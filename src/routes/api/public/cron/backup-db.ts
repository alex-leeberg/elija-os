/**
 * Weekly database backup cron endpoint — Keyset pagination edition.
 *
 * Phase 0 (May 2026) hardening: per-row streaming + gzip, If-None-Match PUTs,
 * stale-run sweep, prefix override, mandatory manifest.
 *
 * Keyset epic (May 31 2026) adds:
 *   - A static STRATEGY registry that picks the right pagination shape per
 *     table. Default: keyset on `id` (covers 70/74 public tables).
 *   - Edge cases handled explicitly:
 *       • health_observations_minute / _daily → SKIP (rebuilt by
 *         rollup_health_daily() + refresh_day_index() triggers on first
 *         insert into source tables).
 *       • dev_test_credentials → keyset on `email` (text PK).
 *       • daily_reminder_state → full dump (no PK, tiny ephemeral table;
 *         asserts row count stays under guard rail).
 *   - Per-table pagination telemetry (kind, pages, maxPageMs) in manifest.
 *   - `skipped` array in manifest so the restore script knows what to
 *     regenerate vs. what's truly missing.
 *
 * Why keyset over offset (.range): bloated tables like agent_rca_attempts
 * and agent_goal_runs grew past ~290k rows; offset N becomes O(N) on
 * PostgREST and trips the 8s Postgres statement_timeout on the backup role
 * once N > ~2000. Keyset on the indexed PK is O(log n) seek per page and
 * survives unbounded growth.
 *
 * Snapshot consistency: this engine produces a *fuzzy* snapshot — rows
 * inserted with a PK less than the current cursor (rare for v4 UUIDs,
 * ~50% probability per insert) may be skipped, and rows updated after
 * being dumped will reflect the older state. Acceptable for a weekly DR
 * backup; documented in DISASTER_RECOVERY.md §10.0.
 *
 * Trigger via pg_cron (unchanged, /api/public/* bypasses auth):
 *   SELECT net.http_post(
 *     url := 'https://elija.lovable.app/api/public/cron/backup-db',
 *     headers := jsonb_build_object('Content-Type','application/json'),
 *     body := '{}'::jsonb);
 */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { backupKeyPrefix, gzipNdjsonStream, r2Put } from "@/server/r2.server";
import { resolveStrategy, type Strategy } from "@/server/backupStrategy";

const PAGE = 1000;
const FULL_DUMP_HARD_CAP = 5000;

interface PaginationInfo {
  kind: Strategy["kind"];
  column?: string;
  pages: number;
  maxPageMs: number;
}

interface TableSummary {
  table: string;
  rows: number;
  bytes: number;
  key: string;
  pagination?: PaginationInfo;
  error?: string;
}

interface SkippedTable {
  table: string;
  reason: string;
}

async function listPublicTables(): Promise<string[]> {
  const { data, error } = await supabaseAdmin.rpc("list_public_tables" as never);
  if (error) throw new Error(`list_public_tables: ${error.message}`);
  return ((data ?? []) as Array<{ table_name: string }>).map((r) => r.table_name);
}

async function sweepStaleRuns(): Promise<number> {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("agent_goals")
    .update({
      last_status: "failed",
      last_run_outcome: "failed",
      last_error: "stale: previous run never closed (killed mid-flight)",
    })
    .eq("last_status", "running")
    .lt("last_run_at", cutoff)
    .select("id");
  return Array.isArray(data) ? data.length : 0;
}

/**
 * Pagination engine that dispatches on the per-table Strategy.
 *
 * The yielded values are plain row objects. `pagination` is mutated in place
 * so the manifest can record what happened without a second pass.
 */
async function* paginateRows(
  table: string,
  pagination: PaginationInfo,
): AsyncIterable<unknown> {
  const strat = resolveStrategy(table);
  pagination.kind = strat.kind;

  if (strat.kind === "skip") {
    return; // caller (dumpTable) won't be invoked for skip
  }

  if (strat.kind === "full") {
    const start = Date.now();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabaseAdmin.from as any)(table).select("*");
    if (error) throw new Error(`full ${table}: ${error.message}`);
    const rows = (data ?? []) as unknown[];
    if (rows.length > strat.maxRows) {
      throw new Error(
        `full-dump table ${table} has ${rows.length} rows, exceeds guard rail ${strat.maxRows}. ` +
          `Promote to keyset or raise the cap.`,
      );
    }
    pagination.pages = 1;
    pagination.maxPageMs = Date.now() - start;
    for (const row of rows) yield row;
    return;
  }

  // keyset
  pagination.column = strat.column;
  let cursor: string | number | null = null;
  while (true) {
    const start = Date.now();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let q = (supabaseAdmin.from as any)(table)
      .select("*")
      .order(strat.column, { ascending: true })
      .limit(PAGE);
    if (cursor !== null) q = q.gt(strat.column, cursor);
    const { data, error } = await q;
    if (error) throw new Error(`keyset ${table}@${String(cursor)}: ${error.message}`);
    const ms = Date.now() - start;
    if (ms > pagination.maxPageMs) pagination.maxPageMs = ms;
    if (!data || data.length === 0) break;
    pagination.pages += 1;
    for (const row of data) yield row;
    const last = data[data.length - 1] as Record<string, unknown>;
    const nextCursor = last[strat.column];
    if (nextCursor === null || nextCursor === undefined) {
      // Safety: cursor column is null on the last row → can't keyset further.
      // For id-PK this is impossible (NOT NULL); guard anyway.
      break;
    }
    cursor = nextCursor as string | number;
    if (data.length < PAGE) break;
  }
}

async function dumpTable(table: string, prefix: string): Promise<TableSummary> {
  const pagination: PaginationInfo = { kind: "keyset", pages: 0, maxPageMs: 0 };
  let rows = 0;
  const gz = await gzipNdjsonStream(
    (async function* () {
      for await (const row of paginateRows(table, pagination)) {
        rows += 1;
        yield row;
      }
    })(),
  );
  const key = `${prefix}/db/public/${table}.ndjson.gz`;
  await r2Put({ key, body: gz, contentType: "application/gzip", ifNoneMatch: true });
  return { table, rows, bytes: gz.byteLength, key, pagination };
}

async function* paginateAuthUsers(): AsyncIterable<unknown> {
  let page = 1;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error) throw new Error(`listUsers page=${page}: ${error.message}`);
    const users = data?.users ?? [];
    if (users.length === 0) break;
    for (const u of users) yield u;
    if (users.length < 1000) break;
    page += 1;
  }
}

async function dumpAuthUsers(prefix: string): Promise<TableSummary> {
  let rows = 0;
  const gz = await gzipNdjsonStream(
    (async function* () {
      for await (const u of paginateAuthUsers()) {
        rows += 1;
        yield u;
      }
    })(),
  );
  const key = `${prefix}/db/auth/users.ndjson.gz`;
  await r2Put({ key, body: gz, contentType: "application/gzip", ifNoneMatch: true });
  return { table: "auth.users", rows, bytes: gz.byteLength, key };
}

async function runBackup(prefixOverride: string | null) {
  const startedAt = Date.now();
  const staleSwept = await sweepStaleRuns();
  const prefix = prefixOverride ?? backupKeyPrefix();
  const summaries: TableSummary[] = [];
  const failures: TableSummary[] = [];
  const skipped: SkippedTable[] = [];

  const wrapped = await withGoalRun("backup_db", async () => {
    const tables = await listPublicTables();

    for (const table of tables) {
      const strat = resolveStrategy(table);
      if (strat.kind === "skip") {
        skipped.push({ table, reason: strat.reason });
        continue;
      }
      try {
        summaries.push(await dumpTable(table, prefix));
      } catch (err) {
        const msg = (err as Error).message ?? String(err);
        console.error(`[backup-db] table ${table} failed`, msg);
        failures.push({ table, rows: 0, bytes: 0, key: "", error: msg });
      }
    }

    try {
      summaries.push(await dumpAuthUsers(prefix));
    } catch (err) {
      const msg = (err as Error).message ?? String(err);
      console.error("[backup-db] auth.users failed", msg);
      failures.push({
        table: "auth.users",
        rows: 0,
        bytes: 0,
        key: "",
        error: msg,
      });
    }

    const manifest = {
      kind: "elija-db-backup",
      version: 3,
      prefix,
      staleSwept,
      startedAt: new Date(startedAt).toISOString(),
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      tableCount: tables.length,
      successCount: summaries.length,
      failureCount: failures.length,
      skippedCount: skipped.length,
      totalRows: summaries.reduce((a, s) => a + s.rows, 0),
      totalBytes: summaries.reduce((a, s) => a + s.bytes, 0),
      tables: summaries,
      skipped,
      failures,
    };
    await r2Put({
      key: `${prefix}/_manifest.json`,
      body: new TextEncoder().encode(JSON.stringify(manifest, null, 2)),
      contentType: "application/json",
      ifNoneMatch: true,
    });

    if (failures.length > 0) {
      throw new Error(`partial backup: ${failures.length} table(s) failed`);
    }
    return manifest;
  });

  if (!wrapped.ok) {
    return Response.json(
      {
        ok: false,
        error: wrapped.error?.slice(0, 1000),
        prefix,
        staleSwept,
        durationMs: Date.now() - startedAt,
        partialSummaries: summaries,
        skipped,
        failures,
      },
      { status: 500 },
    );
  }
  return Response.json({ ok: true, staleSwept, ...wrapped.result });
}

function readPrefixOverride(request: Request): string | null {
  const u = new URL(request.url);
  const raw = u.searchParams.get("prefix");
  if (!raw) return null;
  if (!/^[A-Za-z0-9/_.-]+$/.test(raw) || raw.includes("..")) {
    throw new Error("invalid prefix override");
  }
  return raw.replace(/\/+$/, "");
}

export const Route = createFileRoute("/api/public/cron/backup-db")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          return await runBackup(readPrefixOverride(request));
        } catch (err) {
          return Response.json(
            { ok: false, error: (err as Error).message },
            { status: 400 },
          );
        }
      },
      GET: async ({ request }) => {
        try {
          return await runBackup(readPrefixOverride(request));
        } catch (err) {
          return Response.json(
            { ok: false, error: (err as Error).message },
            { status: 400 },
          );
        }
      },
    },
  },
});

// Re-export for tests + restore-script parity. Keeps the only source of truth
// in src/server/backupStrategy.ts.
export { resolveStrategy, FULL_DUMP_HARD_CAP };
