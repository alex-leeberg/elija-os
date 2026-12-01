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
  SNAPSHOT_FK_GRAPH,
  SNAPSHOT_SCHEMA_VERSION,
  SNAPSHOT_TABLES,
  SNAPSHOT_TABLE_ORDER,
  type SnapshotTable,
} from "./manifest";

import { scanText, scrubText, type PiiFinding } from "./scrubber";
import { safeLearningMetadata } from "../demo/learningFixture";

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
  tables: Record<SnapshotTable, { rowCount: number; prunedRows: number }>;
  totalRows: number;
  /** Rows dropped because a REQUIRED parent row is not part of the bundle. */
  totalPrunedRows: number;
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
    if (col in row) out[col] = table === "day_templates" && col === "metadata"
      ? safeLearningMetadata(row[col]) : row[col];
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

/**
 * Transitive orphan pruning.
 *
 * Repeatedly drops any row whose REQUIRED parent id is absent from the
 * bundle, until a full pass changes nothing. Cascades by construction:
 * dropping a `day_templates` row in pass 1 removes its blocks in pass 2.
 *
 * Optional FK values that cannot be resolved are NULLED, never written
 * through — a foreign-tenant UUID must not survive the export.
 */
export function pruneOrphanRows(tables: Record<SnapshotTable, RawRow[]>): {
  tables: Record<SnapshotTable, RawRow[]>;
  pruned: Record<SnapshotTable, number>;
} {
  const out = {} as Record<SnapshotTable, RawRow[]>;
  const pruned = {} as Record<SnapshotTable, number>;
  for (const table of SNAPSHOT_TABLE_ORDER) {
    out[table] = [...(tables[table] ?? [])];
    pruned[table] = 0;
  }

  const idSets = () => {
    const sets = {} as Record<SnapshotTable, Set<string>>;
    for (const table of SNAPSHOT_TABLE_ORDER) {
      sets[table] = new Set(
        out[table]
          .map((row) => row.id)
          .filter((id): id is string => typeof id === "string" && id.length > 0),
      );
    }
    return sets;
  };

  let changed = true;
  // Bounded by the table count: each pass drops at least one row or stops.
  let guard = SNAPSHOT_TABLE_ORDER.length + 2;
  while (changed && guard-- > 0) {
    changed = false;
    const sets = idSets();
    for (const table of SNAPSHOT_TABLE_ORDER) {
      const refs = SNAPSHOT_FK_GRAPH[table] ?? [];
      if (refs.length === 0) continue;
      const kept: RawRow[] = [];
      for (const row of out[table]) {
        let drop = false;
        for (const ref of refs) {
          if (!(ref.column in row)) continue;
          const value = row[ref.column];
          const isSelfRef = ref.parent === table;
          const resolvable =
            typeof value === "string" &&
            value.length > 0 &&
            sets[ref.parent].has(value) &&
            !(isSelfRef && value === row.id);
          if (resolvable) continue;
          if (ref.required) {
            drop = true;
            break;
          }
          if (value != null) row[ref.column] = null;
        }
        if (drop) {
          pruned[table] += 1;
          changed = true;
        } else {
          kept.push(row);
        }
      }
      out[table] = kept;
    }
  }

  return { tables: out, pruned };
}

export function buildSnapshotBundle(
  rawByTable: RawRows,
  now: () => Date = () => new Date(),
): { bundle: SnapshotBundle; preview: SnapshotPreview } {
  const cleaned = {} as Record<SnapshotTable, RawRow[]>;
  const previewTables = {} as SnapshotPreview["tables"];
  const byKind = { name: 0, email: 0, phone: 0 };
  const samples: SnapshotPreview["piiFindings"]["samples"] = [];
  let totalRows = 0;
  let totalPrunedRows = 0;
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
    cleaned[table] = cleanedRows;
  }

  // Relational integrity runs AFTER the allowlist so the preview counters
  // reflect exactly what will be inserted — not what was read.
  const { tables, pruned } = pruneOrphanRows(cleaned);

  for (const table of SNAPSHOT_TABLE_ORDER) {
    previewTables[table] = { rowCount: tables[table].length, prunedRows: pruned[table] };
    totalRows += tables[table].length;
    totalPrunedRows += pruned[table];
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
      totalPrunedRows,

      piiFindings: { total: totalFindings, byKind, samples },
    },
  };
}
