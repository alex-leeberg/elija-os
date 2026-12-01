/**
 * Epic 9.12 — Medical workflow server helpers.
 *
 * - getMedicalDocumentBundle: doc metadata + signed PDF URL + OCR text +
 *   linked future to-dos (with their AI drafts).
 * - listFutureItemsByDay: groups derived to-dos by due_date so the timeline
 *   can render the "N To-Dos" badge per future day.
 * - refineDraft / saveResolution: 4-card actions.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  isPiiEncryptionConfigured,
  readEncryptedClinicalNotes,
  writeEncryptedClinicalNotes,
} from "./pii.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";

const MEDICAL_BUCKET = "medical-documents";

export type MedicalFutureItem = {
  id: string;
  title: string;
  notes: string | null;
  kind: "todo" | "appointment" | "reminder" | "milestone";
  priority: "low" | "normal" | "high" | "urgent";
  status: "pending" | "in_progress" | "completed" | "cancelled";
  dueDate: string | null;
  dueTime: string | null;
  metadata: { [key: string]: string | number | boolean | null };
  aiDraft: string | null;
  aiDraftGeneratedAt: string | null;
  aiDraftModel: string | null;
  resolutionStoragePath: string | null;
  resolutionSignedUrl: string | null;
  resolutionUploadedAt: string | null;
};

export type MedicalDocumentBundle = {
  id: string;
  title: string;
  documentType: string | null;
  documentDate: string | null;
  storagePath: string;
  mimeType: string;
  signedPdfUrl: string | null;
  ocrText: string | null;
  driveWebLink: string | null;
  summary: string | null;
  tags: string[];
  personalNotes: string | null;
  futureItems: MedicalFutureItem[];
};

function rowToFutureItem(row: any, signedResolutionUrl: string | null): MedicalFutureItem {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes ?? null,
    kind: row.kind,
    priority: row.priority,
    status: row.status,
    dueDate: row.due_date ?? null,
    dueTime: row.due_time ?? null,
    metadata: (row.metadata as MedicalFutureItem["metadata"]) ?? {},
    aiDraft: row.ai_draft ?? null,
    aiDraftGeneratedAt: row.ai_draft_generated_at ?? null,
    aiDraftModel: row.ai_draft_model ?? null,
    resolutionStoragePath: row.resolution_storage_path ?? null,
    resolutionSignedUrl: signedResolutionUrl,
    resolutionUploadedAt: row.resolution_uploaded_at ?? null,
  };
}

export async function getMedicalDocumentBundle(
  accessToken: string,
  documentId: string,
): Promise<MedicalDocumentBundle> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const { data: doc, error } = await client
    .from("documents_registry")
    .select("id, title, document_type, document_date, storage_path, mime_type, metadata")
    .eq("id", documentId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (error || !doc) throw new Error("medical-doc-not-found");

  const { data: signed } = await supabaseAdmin.storage
    .from(MEDICAL_BUCKET)
    .createSignedUrl(doc.storage_path, 10 * 60);

  const { data: items } = await client
    .from("future_timeline_items")
    .select(
      "id, title, notes, kind, priority, status, due_date, due_time, metadata, ai_draft, ai_draft_generated_at, ai_draft_model, resolution_storage_path, resolution_uploaded_at",
    )
    .eq("family_id", admin.familyId)
    .eq("source_document_id", documentId)
    .eq("is_deleted", false)
    .order("due_date", { ascending: true, nullsFirst: false });

  const futureItems: MedicalFutureItem[] = [];
  for (const r of (items ?? []) as any[]) {
    let resolutionUrl: string | null = null;
    if (r.resolution_storage_path) {
      const { data: rs } = await supabaseAdmin.storage
        .from(MEDICAL_BUCKET)
        .createSignedUrl(r.resolution_storage_path, 10 * 60);
      resolutionUrl = rs?.signedUrl ?? null;
    }
    futureItems.push(rowToFutureItem(r, resolutionUrl));
  }

  const meta = (doc.metadata as Record<string, unknown>) ?? {};

  let encryptedNotes: string | null = null;
  if (isPiiEncryptionConfigured()) {
    try {
      encryptedNotes = await readEncryptedClinicalNotes(doc.id);
    } catch {
      encryptedNotes = null; // fall back to legacy plaintext below
    }
  }

  return {
    id: doc.id,
    title: doc.title,
    documentType: doc.document_type,
    documentDate: doc.document_date,
    storagePath: doc.storage_path,
    mimeType: doc.mime_type,
    signedPdfUrl: signed?.signedUrl ?? null,
    ocrText: typeof meta.ocr_text === "string" ? (meta.ocr_text as string) : null,
    driveWebLink:
      typeof meta.drive_web_link === "string"
        ? (meta.drive_web_link as string)
        : typeof meta.drive_file_id === "string"
          ? `https://drive.google.com/file/d/${meta.drive_file_id}/view`
          : null,
    summary: typeof meta.summary === "string" ? (meta.summary as string) : null,
    tags: Array.isArray(meta.tags) ? (meta.tags as string[]) : [],
    // Read-through: ciphertext wins, plaintext metadata is the legacy fallback
    // for rows written before field-level encryption was enabled.
    personalNotes:
      encryptedNotes ??
      (typeof meta.personal_notes === "string" ? (meta.personal_notes as string) : null),
    futureItems,
  };
}

/**
 * Returns a map of future_due_date -> { count, documentIds } for the given
 * date range. Powers the red "N To-Dos" badge on future days in the timeline.
 */
export async function listFutureItemsByDayRange(input: {
  accessToken: string;
  fromDate: string;
  toDate: string;
}): Promise<{
  byDay: Array<{ date: string; pendingCount: number; documentIds: string[] }>;
}> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const { data } = await (supabaseAdmin as any)
    .from("future_timeline_items")
    .select("due_date, source_document_id, status")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .in("status", ["pending", "in_progress"])
    .not("due_date", "is", null)
    .gte("due_date", input.fromDate)
    .lte("due_date", input.toDate);

  const map = new Map<string, { pendingCount: number; documentIds: Set<string> }>();
  for (const r of ((data ?? []) as any[])) {
    const date = r.due_date as string;
    const e = map.get(date) ?? { pendingCount: 0, documentIds: new Set<string>() };
    e.pendingCount += 1;
    if (r.source_document_id) e.documentIds.add(r.source_document_id as string);
    map.set(date, e);
  }
  return {
    byDay: Array.from(map.entries()).map(([date, v]) => ({
      date,
      pendingCount: v.pendingCount,
      documentIds: Array.from(v.documentIds),
    })),
  };
}

export async function refineFutureItemDraft(input: {
  accessToken: string;
  itemId: string;
  draft: string;
  model?: string | null;
}): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("future_timeline_items")
    .update({
      ai_draft: input.draft.slice(0, 8000),
      ai_draft_generated_at: new Date().toISOString(),
      ai_draft_model: input.model ?? null,
      updated_by: admin.userId,
    })
    .eq("id", input.itemId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("draft-save-failed");
  return { ok: true };
}

export async function createFutureItemResolutionUploadUrl(input: {
  accessToken: string;
  itemId: string;
  fileName: string;
  mimeType: string;
}): Promise<{ ok: true; storagePath: string; token: string }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  assertSandboxAllowed(admin.familyId, "storage-upload");
  const ext = (input.fileName.split(".").pop() ?? "bin")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 8) || "bin";
  const storagePath = `${admin.familyId}/medical/resolutions/${input.itemId}/${randomUUID()}.${ext}`;
  const { data, error } = await supabaseAdmin.storage
    .from(MEDICAL_BUCKET)
    .createSignedUploadUrl(storagePath, { upsert: false });
  if (error || !data) throw new Error("resolution-upload-url-failed");
  return { ok: true, storagePath, token: data.token };
}

export async function saveDocumentPersonalNotes(input: {
  accessToken: string;
  documentId: string;
  notes: string;
}): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const client = supabaseAdmin as any;
  const { data: doc, error: getErr } = await client
    .from("documents_registry")
    .select("metadata")
    .eq("id", input.documentId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (getErr || !doc) throw new Error("medical-doc-not-found");
  const notes = input.notes.slice(0, 20000);
  const meta = (doc.metadata as Record<string, unknown>) ?? {};

  // Clinical notes are free-form health data (DSGVO Art. 9). When encryption
  // is configured they live only in `clinical_notes_enc`; the plaintext key is
  // actively removed so enabling the key also migrates the row on next save.
  let next: Record<string, unknown> = { ...meta, personal_notes: notes };
  if (isPiiEncryptionConfigured()) {
    await writeEncryptedClinicalNotes(input.documentId, notes);
    const { personal_notes: _dropped, ...rest } = meta;
    next = rest;
  }

  const { error } = await client
    .from("documents_registry")
    .update({ metadata: next, updated_by: admin.userId })
    .eq("id", input.documentId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("notes-save-failed");
  return { ok: true };
}

export async function markFutureItemResolved(input: {
  accessToken: string;
  itemId: string;
  storagePath: string;
}): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  if (!input.storagePath.startsWith(`${admin.familyId}/medical/resolutions/`)) {
    throw new Error("resolution-path-invalid");
  }
  const now = new Date().toISOString();
  const { error } = await (supabaseAdmin as any)
    .from("future_timeline_items")
    .update({
      resolution_storage_path: input.storagePath,
      resolution_uploaded_at: now,
      status: "completed",
      completed_at: now,
      completed_by: admin.userId,
      updated_by: admin.userId,
    })
    .eq("id", input.itemId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("resolution-save-failed");
  return { ok: true };
}

export async function archiveFutureItem(input: {
  accessToken: string;
  itemId: string;
  archive: boolean;
}): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("future_timeline_items")
    .update({ is_deleted: input.archive, updated_by: admin.userId })
    .eq("id", input.itemId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("future-item-archive-failed");
  return { ok: true };
}

export async function listArchivedFutureItemsForDocument(input: {
  accessToken: string;
  documentId: string;
}): Promise<MedicalFutureItem[]> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const client = supabaseAdmin as any;
  const { data: items } = await client
    .from("future_timeline_items")
    .select(
      "id, title, notes, kind, priority, status, due_date, due_time, metadata, ai_draft, ai_draft_generated_at, ai_draft_model, resolution_storage_path, resolution_uploaded_at",
    )
    .eq("family_id", admin.familyId)
    .eq("source_document_id", input.documentId)
    .eq("is_deleted", true)
    .order("due_date", { ascending: true, nullsFirst: false });

  const out: MedicalFutureItem[] = [];
  for (const r of (items ?? []) as any[]) {
    let resolutionUrl: string | null = null;
    if (r.resolution_storage_path) {
      const { data: rs } = await supabaseAdmin.storage
        .from(MEDICAL_BUCKET)
        .createSignedUrl(r.resolution_storage_path, 10 * 60);
      resolutionUrl = rs?.signedUrl ?? null;
    }
    out.push(rowToFutureItem(r, resolutionUrl));
  }
  return out;
}
