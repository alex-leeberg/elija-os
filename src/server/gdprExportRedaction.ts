/**
 * Wave 5.1 · Batch B — export intelligibility rules (pure).
 *
 * GDPR Art. 15(1) requires the data subject to receive an *intelligible*
 * copy of their data. Field-level pgcrypto ciphertext (`*_enc`) and HMAC
 * blind indexes (`*_bidx`) are neither intelligible nor useful to the
 * subject, and shipping them in a downloadable ZIP would weaken the
 * encryption boundary. So the export:
 *
 *   1. strips every ciphertext / blind-index column, and
 *   2. re-adds the decrypted value under a plain, human-readable key.
 *
 * This applies to the GDPR export ONLY. The R2 disaster-recovery backup
 * keeps the raw ciphertext columns — that mirror must never contain
 * decrypted PII.
 *
 * Side-effect free on purpose: the I/O (the `pii_get_*` accessors) lives in
 * `gdpr.server.ts`; the judgement about which columns leave the building
 * lives here and is unit-tested.
 */

/** Column-name suffixes that must never appear in an export bundle. */
export const CIPHER_COLUMN_SUFFIXES = ["_enc", "_bidx"] as const;

export function isCipherColumn(column: string): boolean {
  return CIPHER_COLUMN_SUFFIXES.some((suffix) => column.endsWith(suffix));
}

/** Remove all ciphertext / blind-index columns from a row. */
export function stripCipherColumns<T extends Record<string, unknown>>(
  row: T,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (isCipherColumn(key)) continue;
    out[key] = value;
  }
  return out;
}

/**
 * Tables whose rows carry an encrypted field that must be decrypted back
 * into the export under `plaintextKey`.
 */
export interface DecryptTarget {
  /** Row column holding the id the `pii_get_*` accessor expects. */
  idColumn: string;
  /** Key the decrypted value is written to in the exported JSON. */
  plaintextKey: string;
  /** Ciphertext column — only rows where this is non-null need a lookup. */
  cipherColumn: string;
}

export const DECRYPT_TARGETS: Record<string, DecryptTarget> = {
  documents_registry: {
    idColumn: "id",
    plaintextKey: "clinical_notes",
    cipherColumn: "clinical_notes_enc",
  },
  caregiver_profiles: {
    idColumn: "id",
    plaintextKey: "emergency_contact",
    cipherColumn: "emergency_contact_enc",
  },
  parent_phone_links: {
    idColumn: "id",
    plaintextKey: "phone_e164",
    cipherColumn: "phone_e164_enc",
  },
};

export function decryptTargetFor(table: string): DecryptTarget | null {
  return DECRYPT_TARGETS[table] ?? null;
}

/** True when this row actually holds ciphertext worth a decryption round-trip. */
export function rowNeedsDecryption(row: Record<string, unknown>, target: DecryptTarget): boolean {
  const value = row[target.cipherColumn];
  return value !== null && value !== undefined && value !== "";
}

/** Manifest note emitted when the deployment cannot decrypt (no key). */
export const MISSING_KEY_NOTE =
  "PII_ENCRYPTION_KEY is not configured on this deployment, so encrypted fields " +
  "(clinical notes, emergency contacts, parent phone numbers) could not be decrypted " +
  "and were omitted rather than exported as unreadable ciphertext.";
