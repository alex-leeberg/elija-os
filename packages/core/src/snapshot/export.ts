/**
 * Snapshot exporter — Layer 1.
 *
 * Consumes raw row arrays keyed by table, applies the allowlist from
 * `manifest.ts`, and pipes every string field through the PII scrubber.
 * Produces both:
 *   - `SnapshotBundle` — the JSON payload to hand to the public tenant
 *   - `SnapshotPreview` — the aggregate counters shown in the "Publish
 *     public demo" preview drawer.
 *
 * The exporter is pure: it never touches Supabase, Faker, or `fetch`.
 * The tenant server function is responsible for reading rows out of
 * the private DB and passing them here.
 */
import {
  SNAPSHOT_SCHEMA_VERSION,
  SNAPSHOT_TABLES,
  SNAPSHOT_TABLE_ORDER,
  type SnapshotTable,
} from "./manifest";
import { scanText, scrubText, type PiiFinding } from "./scrubber";

// Row values are `any` (not `unknown`) so serialized bundles remain
// assignable across TanStack Start's server-fn boundary, whose inferred
// return type requires `{}`-compatible values.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RawRow = Record<string, any>;
export type RawRows = Partial<Record<SnapshotTable, RawRow[]>>;

export type SnapshotBundle = {
  schemaVersion: typeof SNAPSHOT_SCHEMA_VERSION;
  generatedAt: string;
  tables: Record<SnapshotTable, RawRow[]>;
};

export type SnapshotPreview = {
  schemaVersion: typeof SNAPSHOT_SCHEMA_VERSION;
  tables: Record<SnapshotTable, { rowCount: number }>;
  totalRows: number;
  piiFindings: {
    total: number;
    byKind: Record<"name" | "email" | "phone", number>;
    samples: Array<{
      table: SnapshotTable;
      column: string;
      finding: PiiFinding;
    }>;
  };
};

const SAMPLE_LIMIT = 12;

function pickAllowedColumns(table: SnapshotTable, row: RawRow) {
  const spec = SNAPSHOT_TABLES[table];
  const out: RawRow = {};
  const findings: Array<{ column: string; finding: PiiFinding }> = [];

  for (const col of spec.passthrough) {
    if (col in row) out[col] = row[col];
  }
  for (const col of spec.scrubbed) {
    const value = row[col];
    if (typeof value === "string") {
      out[col] = scrubText(value);
      for (const f of scanText(value)) findings.push({ column: col, finding: f });
    } else if (value == null) {
      out[col] = null;
    }
    // silently drop non-string values in a scrubbed column — safer than
    // trying to serialize an unexpected shape.
  }
  return { row: out, findings };
}

export function buildSnapshotBundle(
  rawByTable: RawRows,
  now: () => Date = () => new Date(),
): { bundle: SnapshotBundle; preview: SnapshotPreview } {
  const tables = {} as SnapshotBundle["tables"];
  const previewTables = {} as SnapshotPreview["tables"];
  const byKind = { name: 0, email: 0, phone: 0 };
  const samples: SnapshotPreview["piiFindings"]["samples"] = [];
  let totalRows = 0;
  let totalFindings = 0;

  for (const table of SNAPSHOT_TABLE_ORDER) {
    const rawRows = rawByTable[table] ?? [];
    const cleanedRows: RawRow[] = [];
    for (const rawRow of rawRows) {
      const { row, findings } = pickAllowedColumns(table, rawRow);
      cleanedRows.push(row);
      for (const { column, finding } of findings) {
        totalFindings += 1;
        byKind[finding.kind] += 1;
        if (samples.length < SAMPLE_LIMIT) {
          samples.push({ table, column, finding });
        }
      }
    }
    tables[table] = cleanedRows;
    previewTables[table] = { rowCount: cleanedRows.length };
    totalRows += cleanedRows.length;
  }

  const generatedAt = now().toISOString();

  return {
    bundle: {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      generatedAt,
      tables,
    },
    preview: {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      tables: previewTables,
      totalRows,
      piiFindings: { total: totalFindings, byKind, samples },
    },
  };
}
