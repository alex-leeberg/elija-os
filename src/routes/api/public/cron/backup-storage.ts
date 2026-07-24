/**
 * Weekly storage-buckets backup cron endpoint.
 *
 * Mirrors every Supabase Storage bucket to R2 under `storage/<bucket>/<path>`.
 * Incremental: skips objects already present in R2 with the same byte size.
 *
 * Trigger via pg_cron 30 minutes after backup-db:
 *   SELECT net.http_post(
 *     url := 'https://elija.lovable.app/api/public/cron/backup-storage',
 *     headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>',
 *                                   'Content-Type','application/json'),
 *     body := '{}'::jsonb);
 */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { r2Head, r2Put } from "@/server/r2.server";

interface BucketSummary {
  bucket: string;
  objectsSeen: number;
  objectsCopied: number;
  objectsSkipped: number;
  bytesCopied: number;
  errors: Array<{ path: string; error: string }>;
}

const LIST_PAGE = 1000;
const MAX_OBJECT_BYTES = 50 * 1024 * 1024; // 50 MB safety cap per object per run

async function* listBucketRecursive(
  bucket: string,
  prefix = "",
): AsyncGenerator<{ path: string; size: number }> {
  let offset = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { data, error } = await supabaseAdmin.storage.from(bucket).list(prefix, {
      limit: LIST_PAGE,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error(`list ${bucket}/${prefix}: ${error.message}`);
    if (!data || data.length === 0) return;

    for (const entry of data) {
      // Folders have no `id`; recurse.
      const entryName = entry.name;
      const fullPath = prefix ? `${prefix}/${entryName}` : entryName;
      if (!entry.id) {
        yield* listBucketRecursive(bucket, fullPath);
      } else {
        // metadata.size is the bytes; tolerate missing
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const size = Number((entry as any).metadata?.size ?? 0);
        yield { path: fullPath, size };
      }
    }
    if (data.length < LIST_PAGE) return;
    offset += LIST_PAGE;
  }
}

async function mirrorBucket(bucket: string): Promise<BucketSummary> {
  const summary: BucketSummary = {
    bucket,
    objectsSeen: 0,
    objectsCopied: 0,
    objectsSkipped: 0,
    bytesCopied: 0,
    errors: [],
  };

  for await (const obj of listBucketRecursive(bucket)) {
    summary.objectsSeen += 1;
    const key = `storage/${bucket}/${obj.path}`;

    if (obj.size > MAX_OBJECT_BYTES) {
      summary.errors.push({
        path: obj.path,
        error: `oversize (${obj.size} bytes > ${MAX_OBJECT_BYTES})`,
      });
      continue;
    }

    try {
      // Incremental: if R2 already has same byte count, skip.
      const existing = await r2Head(key);
      if (existing !== null && obj.size > 0 && existing === obj.size) {
        summary.objectsSkipped += 1;
        continue;
      }

      const dl = await supabaseAdmin.storage.from(bucket).download(obj.path);
      if (dl.error || !dl.data) {
        throw new Error(dl.error?.message ?? "download returned no data");
      }
      const ab = await dl.data.arrayBuffer();
      const body = new Uint8Array(ab);
      const contentType = dl.data.type || "application/octet-stream";

      await r2Put({ key, body, contentType });
      summary.objectsCopied += 1;
      summary.bytesCopied += body.byteLength;
    } catch (err) {
      const msg = (err as Error).message ?? String(err);
      console.error(`[backup-storage] ${bucket}/${obj.path} failed`, msg);
      summary.errors.push({ path: obj.path, error: msg });
    }
  }

  return summary;
}

export const Route = createFileRoute("/api/public/cron/backup-storage")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const startedAt = Date.now();
        const wrapped = await withGoalRun("backup_storage", async () => {
          const { data: buckets, error } = await supabaseAdmin.storage.listBuckets();
          if (error) throw new Error(`listBuckets: ${error.message}`);

          const summaries: BucketSummary[] = [];
          for (const b of buckets ?? []) {
            try {
              summaries.push(await mirrorBucket(b.name));
            } catch (err) {
              const msg = (err as Error).message ?? String(err);
              console.error(`[backup-storage] bucket ${b.name} fatal`, msg);
              summaries.push({
                bucket: b.name,
                objectsSeen: 0,
                objectsCopied: 0,
                objectsSkipped: 0,
                bytesCopied: 0,
                errors: [{ path: "*", error: msg }],
              });
            }
          }

          const totalErrors = summaries.reduce((a, s) => a + s.errors.length, 0);
          const payload = {
            durationMs: Date.now() - startedAt,
            bucketCount: summaries.length,
            totalCopied: summaries.reduce((a, s) => a + s.objectsCopied, 0),
            totalSkipped: summaries.reduce((a, s) => a + s.objectsSkipped, 0),
            totalBytes: summaries.reduce((a, s) => a + s.bytesCopied, 0),
            totalErrors,
            buckets: summaries,
          };
          if (totalErrors > 0) {
            throw new Error(`partial mirror: ${totalErrors} object error(s)`);
          }
          return payload;
        });

        if (!wrapped.ok) {
          return Response.json(
            { ok: false, error: wrapped.error?.slice(0, 1000), durationMs: Date.now() - startedAt },
            { status: 500 },
          );
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
