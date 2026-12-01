/**
 * Worker-compatible Web Push sender.
 *
 * Why we built this ourselves: the canonical `web-push` npm package depends
 * on Node-only crypto primitives and `https.request` shapes that crash inside
 * Cloudflare Workers (`__dirname is not defined`, native bindings). The Worker
 * runtime DOES expose Web Crypto (`SubtleCrypto`), which is everything we
 * need to build the VAPID JWT (ES256) and POST to the push endpoint.
 *
 * iOS quirks the PO needs us to respect:
 *   - iOS Safari only delivers Web Push when the app is installed as a PWA
 *     (Add to Home Screen). The subscription itself only succeeds inside a
 *     user gesture (the "Push aktivieren" toggle click).
 *   - We send a payload-less push (empty body). The service worker fires its
 *     `push` event with `event.data === null` and shows a static notification.
 *     This avoids the AES128GCM payload-encryption dance, which is finicky on
 *     iOS and unnecessary for our use case — the bear's chat is the source of
 *     truth, the notification is just a tap-target back into the PWA.
 *
 * SECURITY: server-only — never import into a *.functions.ts client surface.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isSandboxBlocked } from "@/lib/demo/sandboxPolicy";

function b64uEncode(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64uDecode(s: string): Uint8Array {
  const padded = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function importVapidPrivateKey(b64uPriv: string, b64uPub: string): Promise<CryptoKey> {
  // The VAPID public key is the uncompressed EC point (0x04 || X || Y).
  const pub = b64uDecode(b64uPub);
  if (pub.length !== 65 || pub[0] !== 0x04) throw new Error("invalid VAPID public key");
  const x = pub.slice(1, 33);
  const y = pub.slice(33, 65);
  const jwk: JsonWebKey = {
    kty: "EC",
    crv: "P-256",
    d: b64uEncode(b64uDecode(b64uPriv)),
    x: b64uEncode(x),
    y: b64uEncode(y),
    ext: true,
  };
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, [
    "sign",
  ]);
}

async function signVapidJwt(audience: string): Promise<string> {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subRaw = process.env.VAPID_SUBJECT ?? "mailto:elija@elija.life";
  if (!pub || !priv) throw new Error("VAPID keys missing");
  const sub = subRaw.startsWith("mailto:") || subRaw.startsWith("https:") ? subRaw : `mailto:${subRaw}`;

  const header = b64uEncode(new TextEncoder().encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = b64uEncode(
    new TextEncoder().encode(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        sub,
      }),
    ),
  );
  const signingInput = `${header}.${payload}`;
  const key = await importVapidPrivateKey(priv, pub);
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${b64uEncode(sig)}`;
}

export type WebPushSendResult = {
  endpoint: string;
  ok: boolean;
  status: number;
  expired: boolean;
  error?: string;
};

/**
 * Fire a payload-less Web Push to a single subscription endpoint.
 * Returns `expired=true` on 404/410 so the caller can hard-delete the row.
 */
export async function sendWebPushToEndpoint(endpoint: string): Promise<WebPushSendResult> {
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;
  let jwt: string;
  try {
    jwt = await signVapidJwt(audience);
  } catch (e: any) {
    return { endpoint, ok: false, status: 0, expired: false, error: e?.message ?? "vapid-sign-failed" };
  }
  const pub = process.env.VAPID_PUBLIC_KEY!;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        TTL: "60",
        Urgency: "normal",
        Authorization: `vapid t=${jwt}, k=${pub}`,
        "Content-Length": "0",
      },
    });
    const expired = res.status === 404 || res.status === 410;
    return {
      endpoint,
      ok: res.ok,
      status: res.status,
      expired,
      error: res.ok ? undefined : `push-${res.status}`,
    };
  } catch (e: any) {
    return { endpoint, ok: false, status: 0, expired: false, error: e?.message ?? "fetch-failed" };
  }
}

/**
 * Fan-out helper: load every active subscription for a user, push to each,
 * and prune expired rows. Returns a count summary the cron can put into its
 * `summary` string.
 */
export async function pushToUser(
  familyId: string,
  userId: string,
  options: { excludeEndpoints?: readonly string[] } = {},
): Promise<{ sent: number; failed: number; expired: number; subscribers: number }> {
  // The public sandbox must never emit a real push notification.
  if (isSandboxBlocked(familyId, "push-send")) return { sent: 0, failed: 0, expired: 0, subscribers: 0 };
  const client = supabaseAdmin as any;
  const { data: subs } = await client
    .from("web_push_subscriptions")
    .select("id, endpoint")
    .eq("family_id", familyId)
    .eq("user_id", userId)
    .is("expired_at", null);

  const excluded = new Set(options.excludeEndpoints ?? []);
  const rows = ((subs ?? []) as Array<{ id: string; endpoint: string }>).filter(
    // The device that produced the event (e.g. the child's tablet in Kid View)
    // must not receive its own notification.
    (r) => !excluded.has(r.endpoint),
  );
  let sent = 0;
  let failed = 0;
  let expired = 0;
  for (const r of rows) {
    const res = await sendWebPushToEndpoint(r.endpoint);
    if (res.ok) {
      sent++;
      await client.from("web_push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("id", r.id);
    } else if (res.expired) {
      expired++;
      await client.from("web_push_subscriptions").update({ expired_at: new Date().toISOString() }).eq("id", r.id);
    } else {
      failed++;
    }
  }
  return { sent, failed, expired, subscribers: rows.length };
}
