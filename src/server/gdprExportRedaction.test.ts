import { describe, it, expect } from "vitest";

import {
  DECRYPT_TARGETS,
  decryptTargetFor,
  isCipherColumn,
  rowNeedsDecryption,
  stripCipherColumns,
} from "./gdprExportRedaction";

describe("isCipherColumn", () => {
  it("flags ciphertext and blind-index columns", () => {
    expect(isCipherColumn("clinical_notes_enc")).toBe(true);
    expect(isCipherColumn("phone_e164_bidx")).toBe(true);
  });

  it("leaves ordinary columns alone", () => {
    expect(isCipherColumn("phone_e164")).toBe(false);
    expect(isCipherColumn("encoding")).toBe(false);
    expect(isCipherColumn("id")).toBe(false);
  });
});

describe("stripCipherColumns", () => {
  it("removes ciphertext but keeps everything else", () => {
    expect(
      stripCipherColumns({
        id: "1",
        title: "Report",
        clinical_notes_enc: "\\x0102",
        phone_e164_bidx: "abc",
        created_at: "2026-01-01",
      }),
    ).toEqual({ id: "1", title: "Report", created_at: "2026-01-01" });
  });

  it("is a no-op for rows without ciphertext", () => {
    expect(stripCipherColumns({ id: "1", value: 3 })).toEqual({ id: "1", value: 3 });
  });
});

describe("decryptTargetFor", () => {
  it("knows the three encrypted tables", () => {
    expect(Object.keys(DECRYPT_TARGETS).sort()).toEqual([
      "caregiver_profiles",
      "documents_registry",
      "parent_phone_links",
    ]);
    expect(decryptTargetFor("documents_registry")?.plaintextKey).toBe("clinical_notes");
  });

  it("returns null for unrelated tables", () => {
    expect(decryptTargetFor("planner_items")).toBeNull();
  });
});

describe("rowNeedsDecryption", () => {
  const target = DECRYPT_TARGETS.caregiver_profiles;

  it("is true when ciphertext is present", () => {
    expect(rowNeedsDecryption({ emergency_contact_enc: "\\x01" }, target)).toBe(true);
  });

  it("is false for null, undefined or empty ciphertext", () => {
    expect(rowNeedsDecryption({ emergency_contact_enc: null }, target)).toBe(false);
    expect(rowNeedsDecryption({}, target)).toBe(false);
    expect(rowNeedsDecryption({ emergency_contact_enc: "" }, target)).toBe(false);
  });
});
