import { fetchAllRows } from "./fetchAllRows";
/**
 * tenantClone.server.ts — copy a curated tenant's configuration into another
 * tenant, with every primary key remapped.
 *
 * Two callers:
 *  1. The 20-minute Demo Sandbox reset (Demo Master → Sandbox).
 *  2. Stripe onboarding (Onboarding Template → the new customer's family).
 *
 * Both need exactly the same thing: the snapshot allowlist tables, FK-safe,
 * family-stamped, id-remapped. The rows are already scrubbed in the curated
 * tenants, so no scrubber runs here — this is tenant→tenant, not private→public.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { findForbiddenCloneTables } from "@elija-os/core/snapshot/clonePolicy";
import { safeLearningMetadata } from "@elija-os/core/demo/learningFixture";
import {
  SNAPSHOT_FK_GRAPH,
  SNAPSHOT_TABLES,
  SNAPSHOT_TABLE_ORDER,
  SNAPSHOT_WIPE_ORDER,
  type SnapshotTable,
} from "@elija-os/core/snapshot/manifest";

/**
 * Reverse dependency order — children before parents.
 *
 * DERIVED from the clone order so the two lists cannot drift. The previous
 * hand-kept list silently missed `locations` / `family_tag_settings` and every
 * sandbox reset then died on a duplicate-key insert.
 */
export const CLONE_WIPE_ORDER: readonly SnapshotTable[] = SNAPSHOT_WIPE_ORDER;

export type TenantCloneResult = {
  sourceFamilyId: string;
  targetFamilyId: string;
  planDate: string | null;
  inserted: Record<string, number>;
  /**
   * Rows skipped because a REQUIRED parent was not cloned — normally because
   * the parent is soft-deleted in the source (e.g. retired symbol sets). This
   * is expected pruning, so it is reported as data, not as a warning: pushing
   * it into `warnings` flipped every single run to "warning" and would have
   * trained the watchdog to ignore real failures.
   */
  orphansDropped: Record<string, number>;
  warnings: string[];
};

function projectedColumns(table: SnapshotTable): string[] {
  const spec = SNAPSHOT_TABLES[table];
  return [...spec.passthrough, ...spec.scrubbed];
}

/**
 * Delete every clonable row (and the family's active symbol set FK) in `familyId`.
 *
 * Deletes ALL rows of the target family per table — including soft-deleted ones.
 * Anything left behind can collide with the incoming copy on a unique index,
 * which is a hard failure, so "leave the tombstones" is not an option here.
 */
export async function wipeTenantTables(familyId: string, warnings: string[]): Promise<void> {
  const db = supabaseAdmin as any;

  // Release the FK first, otherwise the symbol_sets delete is rejected and
  // stale sets pile up on every reset.
  await db.from("families").update({ active_symbol_set_id: null }).eq("id", familyId);

  for (const table of CLONE_WIPE_ORDER) {
    if (table === "saved_routine_items") {
      const { data: routines } = await db
        .from("saved_routines")
        .select("id")
        .eq("family_id", familyId);
      const ids = ((routines ?? []) as Array<{ id: string }>).map((r) => r.id);
      if (ids.length > 0) {
        await db.from("saved_routine_items").delete().in("saved_routine_id", ids);
      }
      continue;
    }
    const { error } = await db.from(table).delete().eq("family_id", familyId);
    if (error) warnings.push(`wipe:${table}:${error.message}`);
  }
}

/**
 * Clone `sourceFamilyId`'s configuration into `targetFamilyId`.
 *
 * `planDate` re-dates the cloned planned day so the target always shows a
 * plan for "today"; pass `null` to keep the source's date.
 */
export async function cloneTenantTables(opts: {
  sourceFamilyId: string;
  targetFamilyId: string;
  planDate?: string | null;
  /** When true the target is wiped first (sandbox reset). */
  wipeFirst?: boolean;
  /**
   * Skip the "source must be a curated, non-empty tenant" guard. Only for
   * tests and one-off scripts that clone from a deliberately sparse source.
   */
  allowEmptySource?: boolean;
  /**
   * Tables to wipe in the target but NOT copy. The Demo Sandbox uses this for
   * `planned_days` / `planned_day_items`: those rows are materialised
   * transactionally by `demo_sandbox_materialise_days`, which also rewrites the
   * dates, remaps concepts/locations and normalises the flow order — a plain
   * row copy would land unordered rows pointing at the Master's concepts.
   */

  excludeTables?: readonly SnapshotTable[];
  /**
   * When false, a rejected insert on one table becomes a warning instead of
   * aborting the whole clone. The sandbox reset sets this so a single bad
   * table can never freeze the public demo again.
   */
  strictInserts?: boolean;
}): Promise<TenantCloneResult> {
  const {
    sourceFamilyId,
    targetFamilyId,
    planDate = null,
    wipeFirst = true,
    allowEmptySource = false,
    excludeTables = [],
    strictInserts = true,
  } = opts;
  if (sourceFamilyId === targetFamilyId) throw new Error("tenant-clone-same-family");

  // PRIVACY GUARD. The manifest is an allowlist, but adding a table there for
  // export/demo purposes must never start shipping the founder's credentials,
  // calendar/Drive sync state, billing rows, or medical history into a paying
  // customer's brand new tenant. Refuse the whole clone instead.
  const forbidden = findForbiddenCloneTables([...SNAPSHOT_TABLE_ORDER]);
  if (forbidden.length > 0) {
    throw new Error(`tenant-clone-forbidden-tables:${forbidden.join(",")}`);
  }

  const db = supabaseAdmin as any;
  const warnings: string[] = [];
  const inserted: Record<string, number> = {};
  const orphansDropped: Record<string, number> = {};

  // LOUD FAILURE GUARD. `wipeFirst` destroys the target before a single row is
  // read from the source, so a wrong/stale source id used to quietly wipe the
  // live demo and replace it with nothing. Refuse to start unless the source
  // actually has a curated plan to copy.
  if (!allowEmptySource) {
    const { count, error: countError } = await db
      .from("planned_day_items")
      .select("id", { count: "exact", head: true })
      .eq("family_id", sourceFamilyId)
      .eq("is_deleted", false);
    if (countError) throw new Error(`tenant-clone-source-unreadable:${countError.message}`);
    if (!count) throw new Error(`tenant-clone-source-empty:${sourceFamilyId}`);
  }

  if (wipeFirst) await wipeTenantTables(targetFamilyId, warnings);

  const idMap = new Map<string, string>();

  for (const table of SNAPSHOT_TABLE_ORDER) {
    if (excludeTables.includes(table)) {
      inserted[table] = 0;
      continue;
    }
    // PostgREST caps a read at 1000 rows. Without paging, a big table (voice
    // clips, plan rows) was silently half-copied and the clone still said "ok".
    let data: Array<Record<string, any>> = [];
    let readFailed = false;
    for (let from = 0; ; from += 1000) {
      const { data: page, error } = await db
        .from(table)
        .select("*")
        .eq("family_id", sourceFamilyId)
        // Deterministic order is REQUIRED: unordered paging lets Postgres
        // repeat rows across pages, which then collides on the primary key.
        .order("id", { ascending: true })
        .range(from, from + 999);
      if (error) {
        warnings.push(`read:${table}:${error.message}`);
        inserted[table] = 0;
        readFailed = true;
        break;
      }
      const rows = (page ?? []) as Array<Record<string, any>>;
      data = data.concat(rows);
      if (rows.length < 1000) break;
    }
    if (readFailed) continue;
    const cols = projectedColumns(table);
    const refs = SNAPSHOT_FK_GRAPH[table] ?? [];

    const sourceRows = ((data ?? []) as Array<Record<string, any>>).filter(
      (row) => row.is_deleted !== true,
    );

    // First pass: allocate new ids so self-referencing FKs resolve.
    for (const row of sourceRows) {
      if (typeof row.id === "string") idMap.set(row.id, crypto.randomUUID());
    }

    const payload: Array<Record<string, any>> = [];
    let droppedOrphans = 0;
    for (const row of sourceRows) {
      const out: Record<string, any> = {};
      for (const col of cols) {
        if (col === "created_at" || col === "updated_at") continue;
        if (col in row) out[col] = table === "day_templates" && col === "metadata"
          ? safeLearningMetadata(row[col]) : row[col];
      }
      out.id = idMap.get(row.id) ?? crypto.randomUUID();

      let dropRow = false;
      for (const ref of refs) {
        const value = out[ref.column];
        if (typeof value === "string" && value.length > 0) {
          const mapped = idMap.get(value);
          if (mapped) out[ref.column] = mapped;
          else if (ref.required) dropRow = true;
          else out[ref.column] = null;
        } else if (ref.required) {
          dropRow = true;
        }
      }
      if (dropRow) {
        droppedOrphans += 1;
        continue;
      }

      out.family_id = targetFamilyId;
      if (table === "planned_days" && planDate) out.plan_date = planDate;
      payload.push(out);
    }

    // One line per table, not per row: 100+ identical entries drowned the real
    // warnings and made every single run look "warning" to the watchdog.
    if (droppedOrphans > 0) orphansDropped[table] = droppedOrphans;

    inserted[table] = 0;
    if (payload.length === 0) continue;

    const { data: written, error: insertError } = await db.from(table).insert(payload).select("id");
    if (insertError) {
      // One bad table must not kill the whole rebuild: the sandbox reset still
      // has a wallet grant, telemetry cleanup and health corpus to do, and a
      // partial demo beats a demo frozen since yesterday. Onboarding keeps the
      // strict behaviour so a half-seeded paying tenant is never silent.
      if (strictInserts) {
        throw new Error(`tenant-clone-insert-failed:${table}:${insertError.message}`);
      }
      warnings.push(`insert:${table}:${insertError.message}`);
      continue;
    }
    inserted[table] = (written ?? []).length;
  }

  // Point the target at a symbol set that actually holds assets, otherwise
  // icon resolution falls back to an empty set and the shell renders blanks.
  const { data: sourceFamily } = await db
    .from("families")
    .select("active_symbol_set_id")
    .eq("id", sourceFamilyId)
    .maybeSingle();
  // A subscribed theme is NOT part of the cloned rows (it belongs to another
  // tenant), so an unmapped id is carried over verbatim instead of dropped.
  const sourceActiveSetId = sourceFamily?.active_symbol_set_id ?? null;
  let activeSetId: string | null = sourceActiveSetId
    ? (idMap.get(sourceActiveSetId) ?? sourceActiveSetId)
    : null;
  if (!activeSetId) {
    const { data: assets } = await fetchAllRows((from, to) =>
      db
        .from("symbol_assets")
        .select("id, symbol_set_id")
        .eq("family_id", targetFamilyId)
        .eq("is_deleted", false)
        .order("id", { ascending: true })
        .range(from, to),
    );
    const counts = new Map<string, number>();
    for (const a of (assets ?? []) as Array<{ symbol_set_id: string }>) {
      counts.set(a.symbol_set_id, (counts.get(a.symbol_set_id) ?? 0) + 1);
    }
    activeSetId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }
  if (activeSetId) {
    const { error } = await db
      .from("families")
      .update({ active_symbol_set_id: activeSetId })
      .eq("id", targetFamilyId);
    if (error) warnings.push(`active-symbol-set:${error.message}`);
  } else {
    warnings.push("active-symbol-set:none-available");
  }

  return { sourceFamilyId, targetFamilyId, planDate, inserted, orphansDropped, warnings };
}
