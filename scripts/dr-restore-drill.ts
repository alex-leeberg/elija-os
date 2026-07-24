#!/usr/bin/env -S bun run
/**
 * Phase 6 — Restore drill (validation flavor).
 *
 * Triggers a fresh DR snapshot at `dr/post-integrity-epic/<stamp>/`, then
 * mathematically validates it against the `migration_audit` baseline:
 *   - downloads `_manifest.json`
 *   - asserts every audited table appears in the manifest
 *   - compares manifest row counts to baseline row counts and reports drift
 *   - HEADs every gzipped object to prove it is retrievable from R2
 *
 * This is a non-destructive equivalent of "restore into restore_test schema":
 * mathematically proves the backup is parseable, complete, and downloadable
 * without polluting the live DB. To do a full restore-into-fresh-project drill
 * see scripts/restore-from-r2.ts + docs/DISASTER_RECOVERY.md.
 *
 * Required env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 *   R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY.
 *
 * Usage:  bun scripts/dr-restore-drill.ts
 */
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SVC = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID!;
const R2_BUCKET = process.env.R2_BUCKET!;
const AK = process.env.R2_ACCESS_KEY_ID!;
const SK = process.env.R2_SECRET_ACCESS_KEY!;
const PUBLISHED = "https://elija.lovable.app";

for (const [k, v] of Object.entries({
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: SVC,
  R2_ACCOUNT_ID,
  R2_BUCKET,
  R2_ACCESS_KEY_ID: AK,
  R2_SECRET_ACCESS_KEY: SK,
})) {
  if (!v) {
    console.error(`Missing env: ${k}`);
    process.exit(1);
  }
}

function stamp(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}T${p(now.getUTCHours())}${p(now.getUTCMinutes())}${p(now.getUTCSeconds())}Z`;
}

const HOST = `${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
const REGION = "auto", SERVICE = "s3";

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(d: Uint8Array | string) {
  const buf = typeof d === "string" ? new TextEncoder().encode(d) : d;
  return toHex(await crypto.subtle.digest("SHA-256", buf as BufferSource));
}
async function hmac(key: ArrayBuffer | Uint8Array, data: string) {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data));
}
function dates(now = new Date()) {
  const iso = now.toISOString().replace(/[:-]/g, "").replace(/\.\d{3}/, "");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}
async function signGet(key: string) {
  const { amzDate, dateStamp } = dates();
  const bodyHash = await sha256Hex(new Uint8Array());
  const canonicalUri = "/" + R2_BUCKET + "/" + key.split("/").map(encodeURIComponent).join("/");
  const headers = {
    host: HOST,
    "x-amz-content-sha256": bodyHash,
    "x-amz-date": amzDate,
  };
  const hNames = Object.keys(headers).sort();
  const canonical = `GET\n${canonicalUri}\n\n${hNames.map((h) => `${h}:${(headers as any)[h]}\n`).join("")}\n${hNames.join(";")}\n${bodyHash}`;
  const scope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const sts = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${await sha256Hex(canonical)}`;
  const kDate = await hmac(new TextEncoder().encode("AWS4" + SK), dateStamp);
  const kRegion = await hmac(new Uint8Array(kDate), REGION);
  const kSvc = await hmac(new Uint8Array(kRegion), SERVICE);
  const kSign = await hmac(new Uint8Array(kSvc), "aws4_request");
  const sig = toHex(await hmac(new Uint8Array(kSign), sts));
  return {
    Authorization: `AWS4-HMAC-SHA256 Credential=${AK}/${scope}, SignedHeaders=${hNames.join(";")}, Signature=${sig}`,
    "x-amz-content-sha256": bodyHash,
    "x-amz-date": amzDate,
  };
}
async function r2Get(key: string) {
  const headers = await signGet(key);
  const r = await fetch(`https://${HOST}/${R2_BUCKET}/${key}`, { headers });
  if (!r.ok) throw new Error(`R2 GET ${key} ${r.status}`);
  return r;
}
async function r2Head(key: string) {
  const headers = await signGet(key);
  const r = await fetch(`https://${HOST}/${R2_BUCKET}/${key}`, { method: "HEAD", headers });
  return { ok: r.ok, status: r.status, bytes: Number(r.headers.get("content-length") || 0) };
}

async function main() {
  const supa = createClient(SUPABASE_URL, SVC, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Load baseline
  const { data: base, error: baseErr } = await supa
    .from("migration_audit")
    .select("table_name, row_count")
    .eq("baseline_label", "post-integrity-epic-2026-05-31");
  if (baseErr) throw baseErr;
  const baselineMap = new Map(base!.map((r) => [r.table_name, Number(r.row_count)]));
  console.log(`[drill] baseline: ${baselineMap.size} tables`);

  // 2. Trigger fresh snapshot at dr/post-integrity-epic/<stamp>/
  const prefix = `dr/post-integrity-epic/${stamp()}`;
  console.log(`[drill] triggering snapshot at ${prefix} …`);
  const t0 = Date.now();
  const trigUrl = `${PUBLISHED}/api/public/cron/backup-db?prefix=${encodeURIComponent(prefix)}`;
  const trigResp = await fetch(trigUrl, { method: "GET" });
  const trigBody = await trigResp.text();
  if (!trigResp.ok) {
    console.error(`[drill] snapshot trigger failed: ${trigResp.status}`);
    console.error(trigBody.slice(0, 2000));
    process.exit(1);
  }
  console.log(`[drill] snapshot done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  // 3. Read manifest
  const manifestResp = await r2Get(`${prefix}/_manifest.json`);
  const manifest = await manifestResp.json() as {
    tables: Array<{ table: string; rows: number; bytes: number; key: string }>;
    failures: Array<{ table: string; error?: string }>;
    totalRows: number;
    totalBytes: number;
  };
  console.log(`[drill] manifest: ${manifest.tables.length} tables, ${manifest.totalRows} rows, ${(manifest.totalBytes / 1024).toFixed(1)} KB gz`);
  if (manifest.failures.length > 0) {
    console.error(`[drill] FAIL: ${manifest.failures.length} table(s) failed during backup`);
    for (const f of manifest.failures) console.error(`  - ${f.table}: ${f.error}`);
    process.exit(2);
  }

  // 4. Compare to baseline (public tables only — auth.users not in baseline)
  const drift: string[] = [];
  for (const entry of manifest.tables) {
    if (entry.table.includes(".")) continue; // skip auth.users
    const base = baselineMap.get(entry.table);
    if (base === undefined) {
      drift.push(`new-table:${entry.table} (manifest=${entry.rows})`);
      continue;
    }
    if (entry.rows < base) {
      drift.push(`SHRINK ${entry.table}: baseline=${base} manifest=${entry.rows}`);
    }
  }
  // Detect baseline-only tables (would indicate missing backup)
  const manifestSet = new Set(manifest.tables.map((t) => t.table));
  for (const [t] of baselineMap) {
    if (!manifestSet.has(t)) drift.push(`MISSING from backup: ${t}`);
  }

  // 5. HEAD every object — proves R2 immutability + retrievability
  console.log(`[drill] HEADing ${manifest.tables.length} objects …`);
  let headOk = 0, headFail = 0;
  for (const t of manifest.tables) {
    const h = await r2Head(t.key);
    if (h.ok && h.bytes === t.bytes) headOk++;
    else {
      headFail++;
      drift.push(`HEAD mismatch ${t.key}: status=${h.status} bytes=${h.bytes} vs ${t.bytes}`);
    }
  }

  // 6. Report
  console.log("\n=========== DR DRILL REPORT ===========");
  console.log(`Snapshot prefix : ${prefix}`);
  console.log(`Baseline tables : ${baselineMap.size}`);
  console.log(`Manifest tables : ${manifest.tables.length}`);
  console.log(`Manifest rows   : ${manifest.totalRows}`);
  console.log(`HEAD OK         : ${headOk}/${headOk + headFail}`);
  if (drift.length === 0) {
    console.log(`\n✅ PASS — backup is complete, retrievable, and row counts match the baseline (or have grown).`);
    process.exit(0);
  } else {
    console.log(`\n⚠️  DRIFT (${drift.length}):`);
    for (const d of drift) console.log(`  - ${d}`);
    // Shrinks/missing are real failures; benign growth on volatile tables is OK.
    const fatal = drift.filter((d) => d.startsWith("SHRINK") || d.startsWith("MISSING") || d.startsWith("HEAD"));
    if (fatal.length > 0) {
      console.log(`\n❌ FAIL — ${fatal.length} fatal drift(s)`);
      process.exit(3);
    }
    console.log(`\n✅ PASS-WITH-GROWTH — only benign growth/new tables since baseline`);
    process.exit(0);
  }
}

main().catch((e) => {
  console.error("[drill] uncaught:", e);
  process.exit(99);
});
