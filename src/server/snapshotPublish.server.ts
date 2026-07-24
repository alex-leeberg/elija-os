import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  buildSnapshotBundle,
  type RawRows,
  type SnapshotBundle,
  type SnapshotPreview,
} from "@elija-os/core/snapshot/export";
import {
  SNAPSHOT_TABLES,
  SNAPSHOT_TABLE_ORDER,
  type SnapshotTable,
} from "@elija-os/core/snapshot/manifest";

import { getVerifiedAdminFamily } from "./plannerSync.server";

/**
 * Tenant-side glue for the "Publish public demo" pipeline.
 *
 * Pulls only the allowlisted columns from the private DB, hands them
 * to the kernel, and returns either the preview counters (drawer) or
 * the fully-scrubbed bundle (download).
 */
async function loadRawRows(familyId: string): Promise<RawRows> {
  const client = supabaseAdmin as any;
  const out: RawRows = {};
  for (const table of SNAPSHOT_TABLE_ORDER) {
    const spec = SNAPSHOT_TABLES[table];
    const columns = [...spec.passthrough, ...spec.scrubbed].join(", ");
    const query = client
      .from(table)
      .select(columns)
      .eq("family_id", familyId);
    // Skip soft-deleted rows where the flag exists on the table.
    if (["symbol_sets", "symbol_assets", "activity_concepts", "day_templates", "day_template_blocks", "saved_routines"].includes(table)) {
      query.eq("is_deleted", false);
    }
    const { data, error } = await query;
    if (error) throw new Error(`snapshot-load-failed:${table}:${error.message}`);
    out[table] = (data ?? []) as any;
  }
  return out;
}

export async function getSnapshotPreview(accessToken: string): Promise<SnapshotPreview> {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!admin.isSuperAdmin) throw new Error("super-admin-required");
  const rows = await loadRawRows(admin.familyId);
  return buildSnapshotBundle(rows).preview;
}

export async function exportSnapshotBundleForFamily(
  accessToken: string,
): Promise<{ bundle: SnapshotBundle; preview: SnapshotPreview }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!admin.isSuperAdmin) throw new Error("super-admin-required");
  const rows = await loadRawRows(admin.familyId);
  return buildSnapshotBundle(rows);
}
