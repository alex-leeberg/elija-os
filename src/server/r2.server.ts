/**
 * Cloudflare R2 / S3-compatible upload helper using AWS SigV4.
 * Pure Web-Crypto + fetch — works in the Cloudflare Worker runtime.
 *
 * Required env vars (Lovable Cloud → Secrets):
 *   R2_ACCOUNT_ID         Cloudflare account ID
 *   R2_BUCKET             R2 bucket name
 *   R2_ACCESS_KEY_ID      R2 access key
 *   R2_SECRET_ACCESS_KEY  R2 secret key
 *
 * Server-only. Never import from client code.
 */

const REGION = "auto";
const SERVICE = "s3";

function r2Env() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const bucket = process.env.R2_BUCKET;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "R2 not configured. Set R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY in Cloud → Secrets.",
    );
  }
  return {
    accountId,
    bucket,
    accessKeyId,
    secretAccessKey,
    host: `${accountId}.r2.cloudflarestorage.com`,
  };
}

function toHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const buf = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return toHex(await crypto.subtle.digest("SHA-256", buf as BufferSource));
}

async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey(
    "raw",
    key as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data));
}

function amzDates(now = new Date()) {
  const iso = now.toISOString().replace(/[:-]/g, "").replace(/\.\d{3}/, "");
  // YYYYMMDDTHHMMSSZ
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

function encodePath(key: string): string {
  return (
    "/" +
    r2Env().bucket +
    "/" +
    key
      .split("/")
      .map((p) => encodeURIComponent(p))
      .join("/")
  );
}

async function signRequest(opts: {
  method: "PUT" | "HEAD" | "GET";
  key: string;
  bodyHash: string;
  contentType?: string;
  contentLength?: number;
  ifNoneMatch?: boolean;
}): Promise<Record<string, string>> {
  const env = r2Env();
  const { amzDate, dateStamp } = amzDates();
  const canonicalUri = encodePath(opts.key);
  const headersObj: Record<string, string> = {
    host: env.host,
    "x-amz-content-sha256": opts.bodyHash,
    "x-amz-date": amzDate,
  };
  if (opts.contentType) headersObj["content-type"] = opts.contentType;
  if (opts.ifNoneMatch) headersObj["if-none-match"] = "*";

  const sortedHeaderNames = Object.keys(headersObj).sort();
  const canonicalHeaders =
    sortedHeaderNames.map((h) => `${h}:${headersObj[h]}\n`).join("") + "";
  const signedHeaders = sortedHeaderNames.join(";");

  const canonicalRequest =
    `${opts.method}\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${opts.bodyHash}`;
  const credScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const stringToSign =
    `AWS4-HMAC-SHA256\n${amzDate}\n${credScope}\n${await sha256Hex(canonicalRequest)}`;

  const kDate = await hmac(new TextEncoder().encode("AWS4" + env.secretAccessKey), dateStamp);
  const kRegion = await hmac(new Uint8Array(kDate), REGION);
  const kService = await hmac(new Uint8Array(kRegion), SERVICE);
  const kSigning = await hmac(new Uint8Array(kService), "aws4_request");
  const signature = toHex(await hmac(new Uint8Array(kSigning), stringToSign));

  const auth =
    `AWS4-HMAC-SHA256 Credential=${env.accessKeyId}/${credScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const out: Record<string, string> = {
    Authorization: auth,
    "x-amz-content-sha256": opts.bodyHash,
    "x-amz-date": amzDate,
  };
  if (opts.contentType) out["Content-Type"] = opts.contentType;
  if (typeof opts.contentLength === "number")
    out["Content-Length"] = String(opts.contentLength);
  if (opts.ifNoneMatch) out["If-None-Match"] = "*";
  return out;
}

function urlFor(key: string): string {
  const env = r2Env();
  const path = key
    .split("/")
    .map((p) => encodeURIComponent(p))
    .join("/");
  return `https://${env.host}/${env.bucket}/${path}`;
}

/**
 * Upload an object to R2.
 *
 * When `ifNoneMatch` is true, sends `If-None-Match: *` so R2 will return
 * 412 Precondition Failed if the key already exists. This is the
 * immutability contract for backup objects — no backup may ever overwrite
 * another, even if filenames collide due to a clock or scheduler glitch.
 */
export async function r2Put(opts: {
  key: string;
  body: Uint8Array;
  contentType?: string;
  ifNoneMatch?: boolean;
}): Promise<void> {
  const bodyHash = await sha256Hex(opts.body);
  const headers = await signRequest({
    method: "PUT",
    key: opts.key,
    bodyHash,
    contentType: opts.contentType ?? "application/octet-stream",
    contentLength: opts.body.byteLength,
    ifNoneMatch: opts.ifNoneMatch,
  });
  const res = await fetch(urlFor(opts.key), {
    method: "PUT",
    headers,
    body: opts.body as BodyInit,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`R2 PUT ${opts.key} failed ${res.status}: ${text.slice(0, 500)}`);
  }
}


/**
 * Returns object size in bytes if the key exists, or null if missing (404).
 * Throws on other errors.
 */
export async function r2Head(key: string): Promise<number | null> {
  const bodyHash = await sha256Hex(new Uint8Array());
  const headers = await signRequest({ method: "HEAD", key, bodyHash });
  const res = await fetch(urlFor(key), { method: "HEAD", headers });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`R2 HEAD ${key} failed ${res.status}`);
  }
  const len = res.headers.get("content-length");
  return len ? Number(len) : 0;
}

/** Gzip a Uint8Array using Web Streams (CompressionStream is available in Workers). */
export async function gzipBytes(data: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream("gzip");
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(cs);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}


/**
 * Stream-gzip a sequence of NDJSON lines without ever materializing the full
 * uncompressed payload. Each iteration yields one row (without trailing
 * newline); this helper appends "\n" itself. Returns the final gzipped buffer
 * — peak memory is bounded by the gzipped output (≈1/8 of raw NDJSON for
 * typical health data), not by the raw input.
 */
export async function gzipNdjsonStream(
  rows: AsyncIterable<unknown>,
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const cs = new CompressionStream("gzip");
  const writer = cs.writable.getWriter();
  const reader = cs.readable.getReader();

  const outChunks: Uint8Array[] = [];
  let outBytes = 0;

  const pumpOut = (async () => {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        outChunks.push(value);
        outBytes += value.byteLength;
      }
    }
  })();

  for await (const row of rows) {
    await writer.write(enc.encode(JSON.stringify(row) + "\n"));
  }
  await writer.close();
  await pumpOut;

  const out = new Uint8Array(outBytes);
  let off = 0;
  for (const c of outChunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

export function backupKeyPrefix(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const stamp =
    `${y}${m}${d}T` +
    `${String(now.getUTCHours()).padStart(2, "0")}` +
    `${String(now.getUTCMinutes()).padStart(2, "0")}` +
    `${String(now.getUTCSeconds()).padStart(2, "0")}Z`;
  return `weekly/${y}/${m}/${d}/${stamp}`;
}

