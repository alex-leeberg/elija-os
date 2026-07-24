/**
 * Snapshot importer — Layer 2 (strict validator).
 *
 * Runs inside the public demo tenant. Validates the bundle shape with
 * Zod, refuses anything that violates the allowlist (unknown tables,
 * unknown columns, schema-version mismatch), then merges in the
 * deterministic mock health/sleep dataset produced by
 * `mockGenerator.ts`.
 *
 * The importer is pure: it emits a plain in-memory dataset. Actually
 * inserting into the public tenant's DB is the caller's job.
 */
import { z } from "zod";

import {
  SNAPSHOT_SCHEMA_VERSION,
  SNAPSHOT_TABLES,
  SNAPSHOT_TABLE_ORDER,
  type SnapshotTable,
} from "./manifest";
import { generateMockDataset, type MockDataset } from "./mockGenerator";

const RowSchema = z.record(z.string(), z.unknown());

function tableRowsSchema(table: SnapshotTable) {
  const spec = SNAPSHOT_TABLES[table];
  const allowed = new Set<string>([...spec.passthrough, ...spec.scrubbed]);
  return z.array(RowSchema).superRefine((rows, ctx) => {
    rows.forEach((row, index) => {
      for (const key of Object.keys(row)) {
        if (!allowed.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `unknown column "${key}" in ${table}`,
            path: [index, key],
          });
        }
      }
    });
  });
}

export const SnapshotBundleSchema = z.object({
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  generatedAt: z.string().datetime(),
  tables: z.object(
    Object.fromEntries(
      SNAPSHOT_TABLE_ORDER.map((t) => [t, tableRowsSchema(t)]),
    ) as Record<SnapshotTable, ReturnType<typeof tableRowsSchema>>,
  ),
});

export type ValidatedSnapshotBundle = z.infer<typeof SnapshotBundleSchema>;

export type ImportedDataset = {
  bundle: ValidatedSnapshotBundle;
  mock: MockDataset;
};

export function importSnapshotBundle(
  raw: unknown,
  opts: { endsOn: string; days?: number; seed?: number },
): ImportedDataset {
  const parsed = SnapshotBundleSchema.parse(raw);
  const mock = generateMockDataset(opts);
  return { bundle: parsed, mock };
}
