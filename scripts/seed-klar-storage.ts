#!/usr/bin/env bun
/**
 * Seed local or self-hosted Supabase Storage (`symbol-assets` bucket) with
 * "Klar" pictogram files (or your own family image folder).
 *
 * Usage:
 *   SUPABASE_URL="http://127.0.0.1:54321" \
 *   SUPABASE_SERVICE_ROLE_KEY="<your-service-role-key>" \
 *   bun run scripts/seed-klar-storage.ts ./path/to/klar-assets
 *
 * Expects image files (.webp, .png, .jpg) named after their concept key or
 * matching the relative storage path inside the `symbol-assets` bucket.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "symbol-assets";
const KLAR_SET_ID = "7802efb5-8f5b-427d-b70b-4f059e6fdb47";

const MIME_BY_EXT: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

function collectFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      out.push(...collectFiles(full));
    } else if (MIME_BY_EXT[extname(entry).toLowerCase()]) {
      out.push(full);
    }
  }
  return out;
}

async function main() {
  const sourceDir = process.argv[2];
  if (!sourceDir) {
    console.error("Usage: bun run scripts/seed-klar-storage.ts <asset-directory>");
    process.exit(1);
  }

  const url = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"];
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !serviceKey) {
    console.error("Missing SUPABASE_URL (or VITE_SUPABASE_URL) or SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.some((b) => b.name === BUCKET)) {
    const { error } = await supabase.storage.createBucket(BUCKET, { public: false });
    if (error) {
      console.error(`Failed to create bucket ${BUCKET}:`, error.message);
      process.exit(1);
    }
    console.log(`Created private bucket "${BUCKET}".`);
  }

  const files = collectFiles(sourceDir);
  console.log(`Found ${files.length} image(s) in ${sourceDir}. Uploading to ${BUCKET}...`);

  let uploaded = 0;
  let failed = 0;
  for (const filePath of files) {
    const rel = relative(sourceDir, filePath).replaceAll("\\", "/");
    const storagePath = rel.startsWith(`${KLAR_SET_ID}/`) ? rel : `${KLAR_SET_ID}/${rel}`;
    const contentType = MIME_BY_EXT[extname(filePath).toLowerCase()] ?? "application/octet-stream";
    const body = readFileSync(filePath);

    const { error } = await supabase.storage.from(BUCKET).upload(storagePath, body, {
      contentType,
      upsert: true,
    });
    if (error) {
      console.error(`  [ERR] ${storagePath}: ${error.message}`);
      failed++;
    } else {
      uploaded++;
    }
  }

  console.log(`Done. Uploaded: ${uploaded}, Failed: ${failed}`);
  if (failed > 0) process.exit(1);
}

void main();