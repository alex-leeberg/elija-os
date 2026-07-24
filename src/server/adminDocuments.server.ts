import { randomUUID } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

const MEDICAL_DOCUMENTS_BUCKET = "medical-documents";

export type AdminDocumentRecord = {
  id: string;
  title: string;
  documentType: string | null;
  documentDate: string | null;
  storagePath: string;
  mimeType: string;
  fileSizeBytes: number | null;
  createdAt: string;
  signedUrl: string | null;
};

function cleanFileName(name: string) {
  const fallback = "document.pdf";
  const cleaned = (name || fallback).replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 90);
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

export async function getAdminDocumentsState(accessToken: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data, error } = await supabaseAdmin
    .from("documents_registry")
    .select(
      "id, title, document_type, document_date, storage_path, mime_type, file_size_bytes, created_at",
    )
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("document_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) throw new Error("documents-load-failed");

  const documents = await Promise.all(
    (data ?? []).map(async (row) => {
      const { data: signed } = await supabaseAdmin.storage
        .from(MEDICAL_DOCUMENTS_BUCKET)
        .createSignedUrl(row.storage_path, 10 * 60);

      return {
        id: row.id,
        title: row.title,
        documentType: row.document_type,
        documentDate: row.document_date,
        storagePath: row.storage_path,
        mimeType: row.mime_type,
        fileSizeBytes: row.file_size_bytes === null ? null : Number(row.file_size_bytes),
        createdAt: row.created_at,
        signedUrl: signed?.signedUrl ?? null,
      } satisfies AdminDocumentRecord;
    }),
  );

  return { ok: true, documents };
}

export async function createAdminDocumentUpload(
  accessToken: string,
  input: { fileName: string; fileSizeBytes: number; mimeType: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (input.mimeType !== "application/pdf") throw new Error("pdf-required");
  if (input.fileSizeBytes <= 0 || input.fileSizeBytes > 20 * 1024 * 1024) {
    throw new Error("file-size-invalid");
  }

  const storagePath = `${admin.familyId}/medical/${new Date().toISOString().slice(0, 10)}/${randomUUID()}-${cleanFileName(input.fileName)}`;
  const { data, error } = await supabaseAdmin.storage
    .from(MEDICAL_DOCUMENTS_BUCKET)
    .createSignedUploadUrl(storagePath, { upsert: false });

  if (error || !data) throw new Error("document-upload-url-failed");

  return { ok: true, storagePath, token: data.token };
}

export async function registerAdminDocument(
  accessToken: string,
  input: {
    title: string;
    documentType: string;
    documentDate?: string | null;
    storagePath: string;
    mimeType: string;
    fileSizeBytes: number;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!input.storagePath.startsWith(`${admin.familyId}/medical/`)) {
    throw new Error("document-path-invalid");
  }

  const { error } = await supabaseAdmin.from("documents_registry").insert({
    family_id: admin.familyId,
    title: input.title.trim(),
    document_type: input.documentType.trim() || null,
    document_date: input.documentDate || null,
    storage_bucket: MEDICAL_DOCUMENTS_BUCKET,
    storage_path: input.storagePath,
    mime_type: input.mimeType,
    file_size_bytes: input.fileSizeBytes,
    metadata: { extraction_status: "pending" },
    created_by: admin.userId,
    updated_by: admin.userId,
  });

  if (error) throw new Error("document-registry-create-failed");
  return getAdminDocumentsState(accessToken);
}
