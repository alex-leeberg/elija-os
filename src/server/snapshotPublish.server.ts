import { fetchAllRows } from "@/server/fetchAllRows";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  buildSnapshotBundle,
  type RawRows,
  type SnapshotBundle,
  type SnapshotPreview,
} from "@elija-os/core/snapshot/export";
import {
  PLAN_SNAPSHOT_TABLES,
  SNAPSHOT_TABLES,
  SNAPSHOT_TABLE_ORDER,
  type SnapshotTable,
} from "@elija-os/core/snapshot/manifest";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";

/**
 * Tenant-side glue for the "Publish public demo" pipeline.
 *
 * Pulls only the allowlisted columns from the private DB, hands them
 * to the kernel, and returns either the preview counters (drawer) or
 * the fully-scrubbed bundle (download).
 *
 * `planned_days` / `planned_day_items` are scoped to exactly ONE plan date
 * (the published demo day) — never the whole tenant history.
 */
const SOFT_DELETE_TABLES: readonly SnapshotTable[] = [
  "symbol_sets",
  "symbol_assets",
  "activity_concepts",
  "day_templates",
  "day_template_blocks",
  "saved_routines",
  "talk_symbol_assets",
];

export type SnapshotSourcePlan = {
  planDate: string | null;
  itemCount: number;
};

/** Plan dates in the private tenant that actually have items, newest first. */
export async function listSourcePlanDates(
  familyId: string,
  limit = 30,
): Promise<Array<{ planDate: string; itemCount: number }>> {
  const client = supabaseAdmin as any;
  const { data: days, error } = await client
    .from("planned_days")
    .select("id, plan_date")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("plan_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`snapshot-plan-dates-failed:${error.message}`);

  const rows = (days ?? []) as Array<{ id: string; plan_date: string }>;
  if (rows.length === 0) return [];

  const { data: items, error: itemError } = await client
    .from("planned_day_items")
    .select("planned_day_id")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .in(
      "planned_day_id",
      rows.map((r) => r.id),
    );
  if (itemError) throw new Error(`snapshot-plan-dates-failed:${itemError.message}`);

  const counts = new Map<string, number>();
  for (const item of (items ?? []) as Array<{ planned_day_id: string }>) {
    counts.set(item.planned_day_id, (counts.get(item.planned_day_id) ?? 0) + 1);
  }
  return rows
    .map((r) => ({ planDate: r.plan_date, itemCount: counts.get(r.id) ?? 0 }))
    .filter((r) => r.itemCount > 0);
}

async function loadPlanRows(
  familyId: string,
  requestedDate: string | undefined,
): Promise<{ rows: RawRows; planDate: string | null }> {
  const client = supabaseAdmin as any;
  const available = await listSourcePlanDates(familyId);
  const planDate =
    (requestedDate && available.some((d) => d.planDate === requestedDate)
      ? requestedDate
      : undefined) ?? available[0]?.planDate ?? null;

  if (!planDate) return { rows: { planned_days: [], planned_day_items: [] }, planDate: null };

  const dayCols = [
    ...SNAPSHOT_TABLES.planned_days.passthrough,
    ...SNAPSHOT_TABLES.planned_days.scrubbed,
  ].join(", ");
  const { data: day, error: dayError } = await client
    .from("planned_days")
    .select(dayCols)
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (dayError) throw new Error(`snapshot-load-failed:planned_days:${dayError.message}`);
  if (!day) return { rows: { planned_days: [], planned_day_items: [] }, planDate };

  const itemCols = [
    ...SNAPSHOT_TABLES.planned_day_items.passthrough,
    ...SNAPSHOT_TABLES.planned_day_items.scrubbed,
  ].join(", ");
  const { data: items, error: itemError } = await client
    .from("planned_day_items")
    .select(itemCols)
    .eq("family_id", familyId)
    .eq("planned_day_id", (day as { id: string }).id)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  if (itemError) throw new Error(`snapshot-load-failed:planned_day_items:${itemError.message}`);

  return {
    rows: { planned_days: [day as any], planned_day_items: (items ?? []) as any },
    planDate,
  };
}

async function loadRawRows(
  familyId: string,
  planDate?: string,
): Promise<{ rows: RawRows; sourcePlanDate: string | null }> {
  const client = supabaseAdmin as any;
  const out: RawRows = {};
  for (const table of SNAPSHOT_TABLE_ORDER) {
    if ((PLAN_SNAPSHOT_TABLES as readonly string[]).includes(table)) continue;
    const spec = SNAPSHOT_TABLES[table];
    const columns = [...spec.passthrough, ...spec.scrubbed].join(", ");
    let data: any[];
    try {
      ({ data } = await fetchAllRows((from, to) => {
        let query = client.from(table).select(columns).eq("family_id", familyId);
        // Skip soft-deleted rows where the flag exists on the table.
        if (SOFT_DELETE_TABLES.includes(table)) query = query.eq("is_deleted", false);
        return query.order("id", { ascending: true }).range(from, to);
      }));
    } catch (e: any) {
      throw new Error(`snapshot-load-failed:${table}:${e?.message ?? e}`);
    }
    out[table] = data as any;
  }

  const plan = await loadPlanRows(familyId, planDate);
  Object.assign(out, plan.rows);
  return { rows: out, sourcePlanDate: plan.planDate };
}

export async function getSnapshotPreview(
  accessToken: string,
  planDate?: string,
): Promise<SnapshotPreview & { sourcePlanDate: string | null; availableDates: Array<{ planDate: string; itemCount: number }> }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  assertSandboxAllowed(admin.familyId, "snapshot-publish");
  if (!admin.isFounder) throw new Error("founder-required");
  const { rows, sourcePlanDate } = await loadRawRows(admin.familyId, planDate);
  const availableDates = await listSourcePlanDates(admin.familyId);
  return {
    ...buildSnapshotBundle(rows).preview,
    sourcePlanDate,
    availableDates,
  };
}

export async function exportSnapshotBundleForFamily(
  accessToken: string,
  planDate?: string,
): Promise<{ bundle: SnapshotBundle; preview: SnapshotPreview; sourcePlanDate: string | null }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!admin.isFounder) throw new Error("founder-required");
  const { rows, sourcePlanDate } = await loadRawRows(admin.familyId, planDate);
  return { ...buildSnapshotBundle(rows), sourcePlanDate };
}
