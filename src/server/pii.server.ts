/**
 * Field-level PII encryption (Wave 4 — defense in depth).
 *
 * Sensitive free-text columns are stored as pgcrypto ciphertext
 * (`pgp_sym_encrypt`, AES-256). The symmetric key lives ONLY in the
 * server secret `PII_ENCRYPTION_KEY` — a database dump on its own cannot
 * decrypt these fields.
 *
 * All plaintext handling happens inside dedicated SQL accessors
 * (`pii_set_*` / `pii_get_*`, service_role only), so plaintext never
 * travels through PostgREST filters or shows up in query logs. Phone
 * numbers additionally get an HMAC blind index so exact matching keeps
 * working while the value itself is encrypted.
 *
 * Server-only. Never import from client code.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/* eslint-disable @typescript-eslint/no-explicit-any */
const admin = () => supabaseAdmin as any;

function key(): string {
  const value = process.env.PII_ENCRYPTION_KEY;
  if (!value) throw new Error("pii-encryption-key-not-configured");
  return value;
}

/** `true` when the deployment is able to read/write encrypted fields. */
export function isPiiEncryptionConfigured(): boolean {
  return Boolean(process.env.PII_ENCRYPTION_KEY);
}

/**
 * Pure display helper: never render a full phone number in logs, alerts or
 * audit metadata — only the last two digits.
 */
export function maskPhone(phone: string | null | undefined): string {
  const raw = (phone ?? "").replace(/\s+/g, "");
  if (!raw) return "";
  if (raw.length <= 2) return "•".repeat(raw.length);
  return `${"•".repeat(Math.max(3, raw.length - 2))}${raw.slice(-2)}`;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
  const { data, error } = await admin().rpc(fn, args);
  if (error) throw new Error(`${fn}-failed: ${error.message}`);
  return (data ?? null) as T | null;
}

/* ── Parent phone links ──────────────────────────────────────── */

export async function writeEncryptedParentPhone(linkId: string, phoneE164: string): Promise<void> {
  await rpc("pii_set_parent_phone", { _link_id: linkId, _phone: phoneE164, _key: key() });
}

export async function readEncryptedParentPhone(linkId: string): Promise<string | null> {
  return rpc<string>("pii_get_parent_phone", { _link_id: linkId, _key: key() });
}

/** Encrypt any legacy rows that still lack ciphertext. Returns rows touched. */
export async function backfillEncryptedParentPhones(): Promise<number> {
  return (await rpc<number>("pii_backfill_parent_phones", { _key: key() })) ?? 0;
}

/* ── Caregiver emergency contact ─────────────────────────────── */

export async function writeEncryptedEmergencyContact(
  caregiverProfileId: string,
  value: string,
): Promise<void> {
  await rpc("pii_set_emergency_contact", {
    _profile_id: caregiverProfileId,
    _value: value,
    _key: key(),
  });
}

export async function readEncryptedEmergencyContact(
  caregiverProfileId: string,
): Promise<string | null> {
  return rpc<string>("pii_get_emergency_contact", {
    _profile_id: caregiverProfileId,
    _key: key(),
  });
}

/* ── Freeform clinical notes on medical documents ────────────── */

export async function writeEncryptedClinicalNotes(
  documentId: string,
  value: string,
): Promise<void> {
  await rpc("pii_set_clinical_notes", { _document_id: documentId, _value: value, _key: key() });
}

export async function readEncryptedClinicalNotes(documentId: string): Promise<string | null> {
  return rpc<string>("pii_get_clinical_notes", { _document_id: documentId, _key: key() });
}
