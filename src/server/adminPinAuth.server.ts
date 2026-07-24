/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash, randomBytes, timingSafeEqual } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { normalizeAdminEmail } from "./plannerSync.server";

// Rate limit: 5 failed attempts per IP per 15 minutes.
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_FAILURES = 5;

export type PinSignInResult = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number | null;
  email: string;
};

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function hashIp(ip: string): string {
  // Hash the IP so we don't store raw IPs in the DB.
  return sha256(`elija-pin-ip:${ip}`);
}

function getMasterEmail(): string {
  const email = normalizeAdminEmail(process.env.MASTER_ADMIN_EMAIL ?? "");
  if (!email) throw new Error("master-admin-email-not-configured");
  return email;
}

/**
 * Resolve the active PIN hash. Priority:
 *   1. Row in `admin_master_pin` (rotated from Settings UI).
 *   2. Bootstrap secret `MASTER_ADMIN_BOOTSTRAP_PIN_HASH` (used on first run
 *      so the PO can sign in once and rotate from the UI).
 */
async function resolveActivePinHash(): Promise<string | null> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("admin_master_pin")
    .select("pin_hash")
    .limit(1)
    .maybeSingle();
  if (data?.pin_hash) return data.pin_hash as string;
  const bootstrap = process.env.MASTER_ADMIN_BOOTSTRAP_PIN_HASH ?? "";
  return bootstrap.trim() ? bootstrap.trim().toLowerCase() : null;
}

async function recordAttempt(ipHash: string, succeeded: boolean) {
  const client = supabaseAdmin as any;
  await client.from("admin_pin_attempts").insert({ ip_hash: ipHash, succeeded });
}

async function isRateLimited(ipHash: string): Promise<boolean> {
  const client = supabaseAdmin as any;
  const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();
  const { count } = await client
    .from("admin_pin_attempts")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .eq("succeeded", false)
    .gte("attempted_at", since);
  return (count ?? 0) >= RATE_LIMIT_MAX_FAILURES;
}

function constantTimeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Mint a real Supabase session for the master admin email.
 *
 * We use admin.generateLink({ type: 'magiclink' }) to obtain a one-shot
 * token_hash, then immediately consume it via auth.verifyOtp on a fresh
 * client. The result is a normal { access_token, refresh_token } pair —
 * downstream code (getVerifiedAdminFamily, RLS) is unchanged.
 */
async function mintMasterAdminSession(email: string): Promise<PinSignInResult> {
  // 1. Ensure the user exists. generateLink will create them if missing, but
  //    we want predictable behavior and to surface configuration errors early.
  const adminApi = (supabaseAdmin as any).auth.admin;
  const { data: linkData, error: linkError } = await adminApi.generateLink({
    type: "magiclink",
    email,
  });
  if (linkError || !linkData) {
    throw new Error(
      `master-pin-link-failed: ${linkError?.message ?? "no link payload"}`,
    );
  }

  const tokenHash: string | undefined =
    linkData.properties?.hashed_token ?? linkData.hashed_token;
  if (!tokenHash) throw new Error("master-pin-link-missing-token");

  // 2. Build a fresh Supabase client (anon key) to consume the OTP. We don't
  //    use the admin client here because verifyOtp on the service-role client
  //    would not return a session.
  const { createClient } = await import("@supabase/supabase-js");
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const anonKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !anonKey) throw new Error("supabase-public-config-missing");

  const otpClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: verifyData, error: verifyError } = await otpClient.auth.verifyOtp({
    type: "magiclink",
    token_hash: tokenHash,
  });

  if (verifyError || !verifyData?.session) {
    throw new Error(
      `master-pin-verify-failed: ${verifyError?.message ?? "no session returned"}`,
    );
  }

  const session = verifyData.session;
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? null,
    email,
  };
}

async function logPinAudit(
  action: string,
  metadata: Record<string, unknown>,
  actorUserId: string | null,
) {
  // We need a family_id for the audit row. Use the first family that the
  // master admin email belongs to (via family_invites), falling back to a
  // null-safe no-op if not yet bootstrapped.
  try {
    const email = getMasterEmail();
    const inviteClient = supabaseAdmin as any;
    const { data: invite } = await inviteClient
      .from("family_invites")
      .select("family_id")
      .ilike("email", email)
      .eq("is_deleted", false)
      .is("revoked_at", null)
      .limit(1)
      .maybeSingle();
    if (!invite?.family_id) return;
    const auditClient = supabaseAdmin as any;
    await auditClient.from("audit_events").insert({
      family_id: invite.family_id,
      actor_user_id: actorUserId,
      action,
      entity_table: "admin_master_pin",
      entity_id: null,
      metadata,
    });
  } catch {
    /* audit is best-effort */
  }
}

export async function signInWithMasterPin(input: {
  pin: string;
  ip: string;
}): Promise<PinSignInResult> {
  const ipHash = hashIp(input.ip || "unknown");

  if (await isRateLimited(ipHash)) {
    throw new Error("master-pin-rate-limited");
  }

  const activeHash = await resolveActivePinHash();
  if (!activeHash) {
    throw new Error("master-pin-not-configured");
  }

  const candidateHash = sha256(input.pin).toLowerCase();
  const ok = constantTimeEqual(candidateHash, activeHash.toLowerCase());

  if (!ok) {
    await recordAttempt(ipHash, false);
    await logPinAudit("admin_pin_signin_failed", { ipHash }, null);
    throw new Error("master-pin-invalid");
  }

  const email = getMasterEmail();
  const session = await mintMasterAdminSession(email);
  await recordAttempt(ipHash, true);
  await logPinAudit("admin_pin_signin", { ipHash, email }, null);
  return session;
}

/**
 * Update the master PIN. Caller must already hold a valid admin session
 * (verified by the calling server function via getVerifiedAdminFamily).
 */
export async function updateMasterPin(input: {
  newPin: string;
  actorUserId: string;
  actorEmail: string;
}): Promise<{ ok: true; updatedAt: string }> {
  if (!/^\d{6}$/.test(input.newPin)) {
    throw new Error("master-pin-must-be-6-digits");
  }
  const newHash = sha256(input.newPin).toLowerCase();
  const client = supabaseAdmin as any;
  const email = getMasterEmail();

  const { data: existing } = await client
    .from("admin_master_pin")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await client
      .from("admin_master_pin")
      .update({ pin_hash: newHash, email, updated_by: input.actorUserId })
      .eq("id", existing.id);
    if (error) throw new Error(`master-pin-update-failed: ${error.message}`);
  } else {
    const { error } = await client
      .from("admin_master_pin")
      .insert({ pin_hash: newHash, email, updated_by: input.actorUserId });
    if (error) throw new Error(`master-pin-create-failed: ${error.message}`);
  }

  await logPinAudit(
    "admin_pin_rotated",
    { actorEmail: input.actorEmail },
    input.actorUserId,
  );

  return { ok: true, updatedAt: new Date().toISOString() };
}

export async function getMasterPinStatus(): Promise<{
  configured: boolean;
  source: "db" | "bootstrap" | "none";
  email: string | null;
  updatedAt: string | null;
}> {
  let email: string | null = null;
  try {
    email = getMasterEmail();
  } catch {
    email = null;
  }
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("admin_master_pin")
    .select("updated_at")
    .limit(1)
    .maybeSingle();
  if (data?.updated_at) {
    return { configured: true, source: "db", email, updatedAt: data.updated_at };
  }
  if ((process.env.MASTER_ADMIN_BOOTSTRAP_PIN_HASH ?? "").trim()) {
    return { configured: true, source: "bootstrap", email, updatedAt: null };
  }
  return { configured: false, source: "none", email, updatedAt: null };
}

// Exported for tests / future direct use.
export { sha256 as _sha256, randomBytes as _randomBytes };
