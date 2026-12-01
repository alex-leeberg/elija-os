import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import {
  createAdminDocumentUploadUrl,
  getAdminDocuments,
  registerAdminMedicalDocument,
} from "@/server/adminDocuments.functions";

export const Route = createFileRoute("/admin/documents")({ component: AdminDocuments });

type AdminDocumentRecord = {
  id: string;
  title: string;
  documentType: string | null;
  documentDate: string | null;
  fileSizeBytes: number | null;
  createdAt: string;
  signedUrl: string | null;
};

const documentTypes = ["Arztbrief", "Diagnose", "Laborbericht", "Therapie-Notiz", "Sonstiges"];

function AdminDocuments() {
  const getDocuments = useServerFn(getAdminDocuments);
  const createUploadUrl = useServerFn(createAdminDocumentUploadUrl);
  const registerDocument = useServerFn(registerAdminMedicalDocument);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [documents, setDocuments] = useState<AdminDocumentRecord[]>([]);
  const [title, setTitle] = useState("");
  const [documentType, setDocumentType] = useState(documentTypes[0]);
  const [documentDate, setDocumentDate] = useState(new Date().toISOString().slice(0, 10));
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<"loading" | "idle" | "uploading" | "saved" | "error">(
    "loading",
  );

  useEffect(() => {
    let isMounted = true;
    async function loadDocuments() {
      try {
        const accessToken = await getAccessToken();
        const result = await getDocuments({ data: { accessToken } });
        if (!isMounted) return;
        setDocuments(result.documents);
        setStatus("idle");
      } catch {
        if (isMounted) setStatus("error");
      }
    }
    void loadDocuments();
    return () => {
      isMounted = false;
    };
  }, [getDocuments]);

  async function getAccessToken() {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) throw new Error("admin-auth-required");
    return accessToken;
  }

  function selectFile(nextFile: File | undefined) {
    if (!nextFile) return;
    if (nextFile.type !== "application/pdf") {
      setStatus("error");
      return;
    }
    setFile(nextFile);
    if (!title.trim()) setTitle(nextFile.name.replace(/\.pdf$/i, ""));
    setStatus("idle");
  }

  async function uploadDocument() {
    if (!file || !title.trim()) return;
    setStatus("uploading");
    try {
      const accessToken = await getAccessToken();
      const upload = await createUploadUrl({
        data: {
          accessToken,
          fileName: file.name,
          fileSizeBytes: file.size,
          mimeType: "application/pdf",
        },
      });

      const { error: uploadError } = await supabase.storage
        .from("medical-documents")
        .uploadToSignedUrl(upload.storagePath, upload.token, file, {
          contentType: "application/pdf",
        });
      if (uploadError) throw uploadError;

      const result = await registerDocument({
        data: {
          accessToken,
          title,
          documentType,
          documentDate: documentDate || null,
          storagePath: upload.storagePath,
          mimeType: "application/pdf",
          fileSizeBytes: file.size,
        },
      });

      setDocuments(result.documents);
      setTitle("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 1000);
    } catch {
      setStatus("error");
    }
  }

  return (
    <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="rounded-[28px] border border-border glass-slate p-6 text-card-foreground shadow-sm">
        <div className="border-b border-border/70 pb-5">
          <h2 className="text-2xl font-semibold tracking-normal">Documents</h2>
          <p className="mt-1 text-sm text-muted-foreground">Private medical PDF registry.</p>
        </div>

        <div className="mt-6 space-y-5">
          <label className="block text-sm font-semibold text-muted-foreground" htmlFor="title">
            Title
            <input
              id="title"
              value={title}
              onChange={(event) => setTitle(event.target.value.slice(0, 180))}
              className="mt-2 w-full rounded-2xl border border-border bg-background px-4 py-3 text-base font-semibold text-foreground outline-none focus:border-primary"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-muted-foreground" htmlFor="type">
              Type
              <select
                id="type"
                value={documentType}
                onChange={(event) => setDocumentType(event.target.value)}
                className="mt-2 w-full rounded-2xl border border-border bg-background px-4 py-3 text-base font-semibold text-foreground outline-none focus:border-primary"
              >
                {documentTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-semibold text-muted-foreground" htmlFor="date">
              Date
              <input
                id="date"
                type="date"
                value={documentDate}
                onChange={(event) => setDocumentDate(event.target.value)}
                className="mt-2 w-full rounded-2xl border border-border bg-background px-4 py-3 text-base font-semibold text-foreground outline-none focus:border-primary"
              />
            </label>
          </div>

          <label
            className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-[24px] border border-dashed border-border bg-background px-5 py-6 text-center transition-colors hover:border-primary"
            htmlFor="pdf-upload"
          >
            <span className="text-base font-semibold text-foreground">
              {file ? file.name : "Select PDF"}
            </span>
            <span className="mt-2 text-sm text-muted-foreground">PDF only · max 20 MB</span>
            <input
              ref={fileInputRef}
              id="pdf-upload"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => selectFile(event.target.files?.[0])}
              className="sr-only"
            />
          </label>

          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-medium text-muted-foreground" aria-live="polite">
              {status === "loading"
                ? "Loading…"
                : status === "uploading"
                  ? "Uploading…"
                  : status === "saved"
                    ? "Saved"
                    : status === "error"
                      ? "Could not sync"
                      : ""}
            </p>
            <button
              type="button"
              onClick={uploadDocument}
              disabled={!file || !title.trim() || status === "uploading" || status === "loading"}
              className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              Upload
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-[28px] border border-border glass-slate p-6 text-card-foreground shadow-sm">
        <h2 className="text-2xl font-semibold tracking-normal">Stored PDFs</h2>
        <div className="mt-5 space-y-3">
          {documents.length ? (
            documents.map((document) => (
              <article
                key={document.id}
                className="rounded-[22px] border border-border bg-background p-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold tracking-normal">
                      {document.title}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {document.documentType ?? "Document"} · {document.documentDate ?? "No date"}
                    </p>
                    <p className="mt-1 text-sm font-medium text-muted-foreground">
                      {formatBytes(document.fileSizeBytes)} · Uploaded{" "}
                      {formatDate(document.createdAt)}
                    </p>
                  </div>
                  {document.signedUrl ? (
                    <a
                      href={document.signedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 rounded-full border border-border glass-slate px-4 py-2 text-sm font-semibold text-foreground"
                    >
                      Open
                    </a>
                  ) : null}
                </div>
              </article>
            ))
          ) : (
            <div className="rounded-[22px] border border-border bg-background p-5 text-sm text-muted-foreground">
              No documents uploaded yet.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function formatBytes(value: number | null) {
  if (!value) return "Unknown size";
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
}
