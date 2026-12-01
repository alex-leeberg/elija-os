/**
 * Phase 8.5 — OCR & RAG extraction pipeline (Bear Document Inbox).
 *
 * Flow per Drive PDF:
 *   1. Download PDF bytes (Drive gateway)
 *   2. Upload raw bytes to the `medical-documents` Storage bucket
 *   3. Send PDF to Gemini 2.5 Flash via Lovable AI Gateway with strict JSON prompt
 *      → suggested_title, document_type, document_date, tags[], summary, future_items[]
 *   4. Insert documents_registry row + future_timeline_items rows
 *   5. Move + rename file to processed folder in Drive
 *   6. Log everything in drive_ingest_log
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

import { aiGatewayFetch, AI_CHAT_URL } from "@/server/aiGateway.server";
import { createHash } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { writeHealthObservation } from "./healthObservations.server";
import { familyMayUseSharedGoogle } from "./tenantOwner.server";
import { downloadFile, listInboxPdfs, moveAndRenameFile, DriveMoveError, type DriveFile } from "./driveClient.server";
import { evaluateBackfillGate, DEFAULT_BACKFILL_THRESHOLD_MONTHS } from "@/lib/medical/backfillGate";

const AI_GATEWAY_CHAT = AI_CHAT_URL;
const EXTRACTION_MODEL = "google/gemini-2.5-flash";
export const STORAGE_BUCKET = "medical-documents";

/* ---------------- Types ---------------- */

export type ExtractedFutureItem = {
  title: string;
  notes?: string | null;
  kind: "todo" | "appointment" | "reminder" | "milestone";
  priority: "low" | "normal" | "high" | "urgent";
  due_date?: string | null;
  due_time?: string | null;
};

/** Phase 2.1 — clinical measurements extracted from a document. */
export type ExtractedMeasurement = {
  metric_key: string; // e.g. "weight", "hb"
  value_numeric: number;
  unit?: string | null;
  observed_date?: string | null; // YYYY-MM-DD (falls back to document_date)
};

export type ExtractedDocument = {
  suggested_title: string;
  document_type: string;
  document_date: string | null;
  tags: string[];
  summary: string;
  future_items: ExtractedFutureItem[];
  /** Phase 2.1 — body measurements + lab values found in the document. */
  measurements?: ExtractedMeasurement[];
  /** Phase 2.2 — issuer / clinic / lab origin label, e.g. "Klinikum Josephinum". */
  origin_label?: string | null;
};

export type IngestResult = {
  driveFileId: string;
  driveFileName: string;
  status: "processed" | "skipped" | "failed";
  documentId?: string;
  futureItemIds?: string[];
  measurementsInserted?: number;
  backfillMode?: boolean;
  error?: string;
};


/* ---------------- Helpers ---------------- */

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  // btoa is available in the Worker runtime
  return typeof btoa === "function" ? btoa(binary) : Buffer.from(binary, "binary").toString("base64");
}

export function safeFilename(name: string): string {
  return name.replace(/[^\w\d._-]+/g, "_").slice(0, 120);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/* ---------------- Extraction ---------------- */

const EXTRACTION_SYSTEM_PROMPT = `You are an OCR + medical document analyst for a neurodivergent child's family timeline.
Given a PDF (clinic report, school letter, prescription, therapy plan, lab result, invoice, etc.), extract structured metadata.

Rules:
- Respond with VALID JSON only — no prose, no markdown, no code fences.
- Conform to this schema:
  {
    "suggested_title": string (max 80 chars, human-friendly),
    "document_type": one of ["clinic_report","prescription","therapy_plan","school","invoice","insurance","assessment","lab_result","other"],
    "document_date": "YYYY-MM-DD" or null (the date the document is ABOUT, not today),
    "origin_label": string | null (the issuer/clinic/lab name, e.g. "Klinikum Josephinum", "Labor Becker"; null if not visible),
    "tags": string[] (3-6 short lowercase tags),
    "summary": string (2-4 sentences, plain language for a parent),
    "measurements": Array<{
      "metric_key": one of ["weight","height","head_circumference","hb","hct","wbc","rbc","platelets","crp","ferritin","glucose"],
      "value_numeric": number (in the canonical unit listed below),
      "unit": string | null,
      "observed_date": "YYYY-MM-DD" | null (defaults to document_date if missing)
    }>,
    "future_items": Array<{
      "title": string,
      "notes": string | null,
      "kind": "todo" | "appointment" | "reminder" | "milestone",
      "priority": "low" | "normal" | "high" | "urgent",
      "due_date": "YYYY-MM-DD" | null,
      "due_time": "HH:MM" | null
    }>
  }
- measurements: ONLY include values you can directly read with high confidence.
  Canonical units: weight=kg, height=cm, head_circumference=cm, hb=g/dL, hct=%,
  wbc=10^3/µL, rbc=10^6/µL, platelets=10^3/µL, crp=mg/L, ferritin=ng/mL, glucose=mg/dL.
  Convert if the document uses a different unit (e.g. grams → kg). Skip if ambiguous.
- future_items: ONLY include actionable follow-ups with a future date or clear next step.
  If none, return [].
- Never invent dates or numbers. If unsure, omit the field / set to null.

LANGUAGE LOCK (CRITICAL):
- ALL output strings (suggested_title, summary, tags, future_items.title, future_items.notes,
  origin_label) MUST be in GERMAN, regardless of source language.
- Tags stay short, lowercase, German (e.g. "neurologie","logopädie","schlaf").`;


/** Minimum readable characters per page before we trust the PDF's text layer. */
const MIN_TEXT_CHARS_PER_PAGE = 80;

/**
 * Read the PDF's text on OUR server. Returns null for scans (no text layer).
 * The raw PDF is never sent to the AI — only this text, which the gateway
 * then pseudonymizes.
 */
export async function extractPdfTextLocally(bytes: Uint8Array): Promise<string | null> {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { totalPages, text } = await extractText(pdf, { mergePages: true });
    const clean = String(text ?? "").replace(/\s+/g, " ").trim();
    if (clean.length < MIN_TEXT_CHARS_PER_PAGE * Math.max(1, totalPages)) return null;
    return clean.slice(0, 120_000);
  } catch (err) {
    console.error("[ocr] local pdf text extraction failed", err);
    return null;
  }
}

export async function extractWithGemini(input: {
  familyId?: string | null;
  pdfBytes: Uint8Array;
  fileName: string;
  /** Parent explicitly allowed sending this scanned document unfiltered. */
  allowScanUpload?: boolean;
}): Promise<ExtractedDocument> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("ocr-missing-LOVABLE_API_KEY");

  const localText = await extractPdfTextLocally(input.pdfBytes);
  if (!localText && !input.allowScanUpload) {
    // Scans cannot be anonymized — never send them silently.
    throw new Error("ocr-needs-consent: scanned document cannot be anonymized");
  }

  const userContent = localText
    ? [
        {
          type: "text",
          text: `Extract structured metadata from this document text (filename: "${input.fileName}"). Return strict JSON only.\n\n---\n${localText}`,
        },
      ]
    : [
        {
          type: "text",
          text: `Extract structured metadata from this PDF (filename: "${input.fileName}"). Return strict JSON only.`,
        },
        {
          type: "image_url",
          image_url: { url: `data:application/pdf;base64,${bytesToBase64(input.pdfBytes)}` },
        },
      ];

  const body = {
    model: EXTRACTION_MODEL,
    messages: [
      { role: "system", content: EXTRACTION_SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ],
    response_format: { type: "json_object" as const },
  };

  const res = await aiGatewayFetch(AI_GATEWAY_CHAT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  }, { familyId: input.familyId ?? null, trigger: "cron", document: true });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`ocr-gateway-failed [${res.status}]: ${text.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = data.choices?.[0]?.message?.content?.trim() ?? "";
  if (!raw) throw new Error("ocr-empty-response");

  let parsed: ExtractedDocument;
  try {
    parsed = JSON.parse(raw) as ExtractedDocument;
  } catch (err) {
    throw new Error(`ocr-bad-json: ${(err as Error).message} :: ${raw.slice(0, 200)}`);
  }

  // Defensive coercion
  parsed.suggested_title = (parsed.suggested_title || input.fileName).slice(0, 80);
  parsed.document_type = parsed.document_type || "other";
  parsed.document_date = parsed.document_date || null;
  parsed.tags = Array.isArray(parsed.tags) ? parsed.tags.slice(0, 8) : [];
  parsed.summary = parsed.summary || "";
  parsed.future_items = Array.isArray(parsed.future_items) ? parsed.future_items.slice(0, 20) : [];

  return parsed;
}

/* ---------------- Ingest one file ---------------- */

async function recordLog(input: {
  familyId: string;
  driveFileId: string;
  driveFileName: string;
  status: string;
  documentId?: string | null;
  error?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const client = supabaseAdmin as any;
  await client.from("drive_ingest_log").upsert(
    {
      family_id: input.familyId,
      drive_file_id: input.driveFileId,
      drive_file_name: input.driveFileName,
      status: input.status,
      document_id: input.documentId ?? null,
      error: input.error ?? null,
      metadata: input.metadata ?? {},
      updated_at: new Date().toISOString(),
    },
    { onConflict: "family_id,drive_file_id" },
  );
}

async function alreadyProcessed(familyId: string, driveFileId: string): Promise<boolean> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("drive_ingest_log")
    .select("status")
    .eq("family_id", familyId)
    .eq("drive_file_id", driveFileId)
    .maybeSingle();
  return data?.status === "processed" || data?.status === "processed_move_failed";
}

/** Phase 2 — resolve metric_key (e.g. "weight") to a metric_type_id. Family
 *  rows beat global rows on key conflict. Cached per-call via the input map. */
async function loadMetricTypeIds(
  familyId: string,
  keys: string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (keys.length === 0) return result;
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("health_metric_types")
    .select("id, key, family_id")
    .eq("is_deleted", false)
    .in("key", keys)
    .or(`family_id.is.null,family_id.eq.${familyId}`);
  for (const row of (data ?? []) as Array<{ id: string; key: string; family_id: string | null }>) {
    // Prefer family-scoped over global.
    if (!result.has(row.key) || row.family_id) {
      result.set(row.key, row.id);
    }
  }
  return result;
}

/** Phase 2 — read the family's backfill threshold (months). Defaults to 6. */
export async function loadBackfillThresholdMonths(familyId: string): Promise<number> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("family_settings")
    .select("backfill_threshold_months")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  const raw = data?.backfill_threshold_months;
  return typeof raw === "number" && Number.isFinite(raw)
    ? raw
    : DEFAULT_BACKFILL_THRESHOLD_MONTHS;
}

/** Phase 2 — insert extracted measurements as health_observations. Uses
 *  source='ocr_drive' + origin_label + metadata.source_document_id so the
 *  partial unique index `uniq_health_obs_ocr_per_doc_metric_time` keeps
 *  re-processing idempotent. Returns the count actually inserted. */
export async function insertMeasurements(input: {
  familyId: string;
  documentId: string;
  driveFileId: string;
  originLabel: string | null;
  documentDate: string | null;
  measurements: ExtractedMeasurement[];
}): Promise<number> {
  if (input.measurements.length === 0) return 0;

  const keys = Array.from(new Set(input.measurements.map((m) => m.metric_key)));
  const typeIds = await loadMetricTypeIds(input.familyId, keys);

  const fallbackDate = input.documentDate ?? todayIso();
  type PendingRow = {
    familyId: string;
    metricTypeId: string;
    observedAt: string;
    valueNumeric: number;
    unit: string | null;
    originLabel: string | null;
    sourceDocumentId: string;
    externalId: string;
    metadata: Record<string, unknown>;
  };
  const rows: PendingRow[] = [];
  for (const m of input.measurements) {
    const typeId = typeIds.get(m.metric_key);
    if (!typeId) continue;
    if (!Number.isFinite(m.value_numeric)) continue;
    const dayPart = (m.observed_date ?? fallbackDate).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayPart)) continue;
    const observedAt = `${dayPart}T12:00:00.000Z`;
    rows.push({
      familyId: input.familyId,
      metricTypeId: typeId,
      observedAt,
      valueNumeric: m.value_numeric,
      unit: m.unit ?? null,
      originLabel: input.originLabel,
      sourceDocumentId: input.documentId,
      externalId: `${input.documentId}:${m.metric_key}:${dayPart}`,
      metadata: {
        drive_file_id: input.driveFileId,
        metric_key: m.metric_key,
      },
    });
  }

  if (rows.length === 0) return 0;

  let inserted = 0;
  // Insert one-by-one so a duplicate (23505) on the partial unique index
  // does not abort the whole batch.
  for (const row of rows) {
    try {
      await writeHealthObservation({
        familyId: row.familyId,
        metricTypeId: row.metricTypeId,
        source: "ocr_drive",
        observedAt: row.observedAt,
        valueNumeric: row.valueNumeric,
        unit: row.unit,
        originLabel: row.originLabel,
        sourceDocumentId: row.sourceDocumentId,
        externalId: row.externalId,
        metadata: row.metadata,
      });
      inserted += 1;
    } catch (err) {
      const code = (err as { pgCode?: string }).pgCode;
      if (code !== "23505") {
        console.warn(
          "[ocr] measurement insert failed",
          (err as Error).message,
        );
      }
    }
  }
  return inserted;
}

export async function ingestDriveFile(input: {
  familyId: string;
  inboxFolderId: string;
  processedFolderId: string;
  file: DriveFile;
}): Promise<IngestResult> {
  const { familyId, file, inboxFolderId, processedFolderId } = input;
  assertSandboxAllowed(familyId, "storage-upload");

  if (await alreadyProcessed(familyId, file.id)) {
    return { driveFileId: file.id, driveFileName: file.name, status: "skipped" };
  }

  try {
    // 1. Download
    const { bytes } = await downloadFile(file.id);
    const hash = sha256Hex(bytes);

    // 2. Upload to storage
    const storagePath = `${familyId}/drive/${hash}_${safeFilename(file.name)}`;
    const { error: uploadError } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, bytes, {
        contentType: "application/pdf",
        upsert: true,
      });
    if (uploadError) throw new Error(`storage-upload-failed: ${uploadError.message}`);

    // 3. Extract + evaluate backfill gate
    let extracted: ExtractedDocument;
    try {
      extracted = await extractWithGemini({ familyId, pdfBytes: bytes, fileName: file.name });
    } catch (err) {
      if (!String((err as Error)?.message ?? "").startsWith("ocr-needs-consent")) throw err;
      // Scan without text layer: store it, never send it. Parents approve per document.
      await (supabaseAdmin as any).from("documents_registry").insert({
        family_id: familyId,
        title: file.name.replace(/\.pdf$/i, ""),
        document_type: "other",
        storage_bucket: STORAGE_BUCKET,
        storage_path: storagePath,
        mime_type: "application/pdf",
        file_size_bytes: bytes.byteLength,
        metadata: { source: "google_drive_ocr", drive_file_id: file.id, original_name: file.name, content_hash: hash, ai_status: "needs_consent" },
      });
      await recordLog({ familyId, driveFileId: file.id, driveFileName: file.name, status: "skipped", documentId: null, error: "needs-consent", metadata: {} } as any);
      return { driveFileId: file.id, driveFileName: file.name, status: "skipped" };
    }
    const thresholdMonths = await loadBackfillThresholdMonths(familyId);
    const gate = evaluateBackfillGate({
      documentDate: extracted.document_date,
      thresholdMonths,
    });

    // 4a. Insert document
    const docClient = supabaseAdmin as any;
    const { data: docRow, error: docErr } = await docClient
      .from("documents_registry")
      .insert({
        family_id: familyId,
        title: extracted.suggested_title,
        document_type: extracted.document_type,
        document_date: extracted.document_date,
        storage_bucket: STORAGE_BUCKET,
        storage_path: storagePath,
        mime_type: "application/pdf",
        file_size_bytes: bytes.byteLength,
        metadata: {
          source: "google_drive_ocr",
          drive_file_id: file.id,
          original_name: file.name,
          tags: extracted.tags,
          summary: extracted.summary,
          origin_label: extracted.origin_label ?? null,
          extraction_model: EXTRACTION_MODEL,
          content_hash: hash,
          backfill_mode: gate.isBackfill,
          backfill_age_months: gate.ageMonths,
        },
      })
      .select("id")
      .single();
    if (docErr || !docRow) throw new Error(`doc-insert-failed: ${docErr?.message ?? "unknown"}`);

    // 4b. Insert clinical measurements ALWAYS (even in backfill mode — those
    //     are the historical data we explicitly want to preserve).
    const measurementsInserted = await insertMeasurements({
      familyId,
      documentId: docRow.id as string,
      driveFileId: file.id,
      originLabel: extracted.origin_label ?? null,
      documentDate: extracted.document_date,
      measurements: extracted.measurements ?? [],
    });

    // 4c. Insert future items ONLY when the document is fresh enough.
    const futureIds: string[] = [];
    if (gate.allowFutureItems && extracted.future_items.length > 0) {
      const rows = extracted.future_items.map((item) => ({
        family_id: familyId,
        title: item.title.slice(0, 200),
        notes: item.notes ?? null,
        kind: item.kind,
        priority: item.priority,
        due_date: item.due_date ?? null,
        due_time: item.due_time ?? null,
        status: "pending",
        tags: ["from-document", ...extracted.tags].slice(0, 8),
        source_document_id: docRow.id,
        metadata: {
          source: "google_drive_ocr",
          source_document_id: docRow.id,
          drive_file_id: file.id,
        },
      }));
      const { data: inserted } = await docClient
        .from("future_timeline_items")
        .insert(rows)
        .select("id");
      for (const r of inserted ?? []) futureIds.push(r.id as string);
    }

    // 5. Move + rename in Drive
    const datePrefix = extracted.document_date ?? todayIso();
    const newName = safeFilename(`${datePrefix}__${extracted.suggested_title}.pdf`);
    let moveError: string | null = null;
    let moveHttpStatus: number | null = null;
    let moveStage: string | null = null;
    try {
      await moveAndRenameFile({
        fileId: file.id,
        fromFolderId: inboxFolderId,
        toFolderId: processedFolderId,
        newName,
        currentParents: file.parents,
      });
    } catch (moveErr) {
      moveError = (moveErr as Error).message;
      if (moveErr instanceof DriveMoveError) {
        moveHttpStatus = moveErr.httpStatus ?? null;
        moveStage = moveErr.stage;
      }
      console.error("[ocr] drive move failed (doc still ingested)", {
        driveFileId: file.id,
        driveFileName: file.name,
        from: inboxFolderId,
        to: processedFolderId,
        renameTo: newName,
        currentParents: file.parents,
        error: moveError,
        httpStatus: moveHttpStatus,
        stage: moveStage,
      });
    }

    await recordLog({
      familyId,
      driveFileId: file.id,
      driveFileName: file.name,
      status: moveError ? "processed_move_failed" : "processed",
      documentId: docRow.id,
      error: moveError,
      metadata: {
        document_type: extracted.document_type,
        future_items: futureIds.length,
        measurements_inserted: measurementsInserted,
        backfill_mode: gate.isBackfill,
        backfill_age_months: gate.ageMonths,
        origin_label: extracted.origin_label ?? null,
        renamed_to: newName,
        move_error: moveError,
        move_http_status: moveHttpStatus,
        move_stage: moveStage,
        // Stable error code so the UI can detect scope-blocked moves without
        // pattern-matching on Google's English error text. 'scope_blocked'
        // means the connector cannot modify this file (drive.file scope).
        move_error_code:
          moveHttpStatus === 403
            ? "scope_blocked"
            : moveError
              ? "move_failed"
              : null,
      },
    });

    return {
      driveFileId: file.id,
      driveFileName: file.name,
      status: "processed",
      documentId: docRow.id,
      futureItemIds: futureIds,
      measurementsInserted,
      backfillMode: gate.isBackfill,
    };
  } catch (err) {
    const message = (err as Error).message ?? String(err);
    console.error("[ocr] ingest failed", file.id, message);
    await recordLog({
      familyId,
      driveFileId: file.id,
      driveFileName: file.name,
      status: "failed",
      error: message.slice(0, 500),
    });
    return { driveFileId: file.id, driveFileName: file.name, status: "failed", error: message };
  }
}

/* ---------------- Top-level batch ---------------- */

export async function pollAllFamilies(input?: { limitPerFamily?: number }): Promise<{
  families: number;
  scanned: number;
  processed: number;
  skipped: number;
  failed: number;
  results: IngestResult[];
}> {
  const limitPerFamily = input?.limitPerFamily ?? 10;
  const client = supabaseAdmin as any;

  const { data: configs, error } = await client
    .from("family_settings")
    .select("family_id, drive_inbox_folder_id, drive_processed_folder_id")
    .eq("is_deleted", false)
    .not("drive_inbox_folder_id", "is", null)
    .not("drive_processed_folder_id", "is", null);
  if (error) throw new Error(`settings-read-failed: ${error.message}`);

  const summary = { families: 0, scanned: 0, processed: 0, skipped: 0, failed: 0, results: [] as IngestResult[] };

  for (const cfg of configs ?? []) {
    // PRIVACY GATE: the Drive connection is workspace-level (the founder's own
    // account), so polling it for a customer tenant would ingest the founder's
    // documents into that family. Only founder-owned tenants may poll.
    if (!(await familyMayUseSharedGoogle(cfg.family_id as string))) {
      console.warn("[ocr] skipping non-founder tenant for shared Drive", cfg.family_id);
      continue;
    }
    summary.families += 1;
    let files: DriveFile[] = [];
    try {
      files = await listInboxPdfs(cfg.drive_inbox_folder_id as string);
    } catch (err) {
      console.error("[ocr] list failed for family", cfg.family_id, (err as Error).message);
      continue;
    }

    for (const file of files.slice(0, limitPerFamily)) {
      summary.scanned += 1;
      const result = await ingestDriveFile({
        familyId: cfg.family_id as string,
        inboxFolderId: cfg.drive_inbox_folder_id as string,
        processedFolderId: cfg.drive_processed_folder_id as string,
        file,
      });
      summary.results.push(result);
      if (result.status === "processed") summary.processed += 1;
      else if (result.status === "skipped") summary.skipped += 1;
      else summary.failed += 1;
    }
  }

  return summary;
}

/* ---------------- Epic 9.14 — Regenerate OCR ---------------- */

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";
import { assertFishForAction, chargeFixedFish } from "@/server/aiBudget.server";

function normalizeTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 40);
}

function matchKey(it: {
  kind: string;
  due_date: string | null;
  due_time: string | null;
  title: string;
}): string {
  return `${it.kind}|${it.due_date ?? ""}|${it.due_time ?? ""}|${normalizeTitle(it.title)}`;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = new Array(n + 1).fill(0).map((_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] =
        a[i - 1] === b[j - 1]
          ? prev
          : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[n];
}

export async function regenerateDocumentOcr(input: {
  accessToken: string;
  documentId: string;
  mode: "soft" | "hard";
  /** Parent approved sending this scanned (non-anonymizable) document once. */
  allowScanUpload?: boolean;
}): Promise<{
  ok: true;
  mode: "soft" | "hard";
  matched: number;
  inserted: number;
  orphaned: number;
  deletedHard: number;
  /** Polish sweep — mirror of `IngestResult.backfillMode` so the UI can
   *  render the same "Backfill" badge consistently in both flows. */
  backfillMode: boolean;
  /** Whole-month age of the document; null when the doc has no date. */
  backfillAgeMonths: number | null;
}> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const client = supabaseAdmin as any;

  // 1. Load doc + bytes
  const { data: doc, error: docErr } = await client
    .from("documents_registry")
    .select("id, title, storage_bucket, storage_path, metadata")
    .eq("id", input.documentId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (docErr || !doc) throw new Error("regenerate-doc-not-found");

  const bucket = doc.storage_bucket ?? STORAGE_BUCKET;
  const dl = await supabaseAdmin.storage.from(bucket).download(doc.storage_path);
  if (dl.error || !dl.data) throw new Error("regenerate-download-failed");
  const bytes = new Uint8Array(await dl.data.arrayBuffer());

  // Premium gate: fixed 1 🐟 price for a user-triggered re-extraction.
  await assertFishForAction(admin.familyId, "ocr_extract");

  // 2. Re-extract (German Language Lock enforced by EXTRACTION_SYSTEM_PROMPT)
  const extracted = await extractWithGemini({ familyId: admin.familyId,
    pdfBytes: bytes,
    fileName: doc.title ?? "document.pdf",
    allowScanUpload: input.allowScanUpload === true,
  });
  if (input.allowScanUpload) {
    await client.from("audit_events").insert({
      family_id: admin.familyId,
      actor_user_id: admin.userId,
      action: "privacy.scan_sent_to_ai",
      entity_table: "documents_registry",
      entity_id: input.documentId,
      metadata: { reason: "parent-consent" },
    });
  }

  // 3. Update document row (preserve personal_notes etc.)
  const existingMeta = (doc.metadata as Record<string, unknown>) ?? {};
  const thresholdMonths = await loadBackfillThresholdMonths(admin.familyId);
  const gate = evaluateBackfillGate({
    documentDate: extracted.document_date,
    thresholdMonths,
  });
  await client
    .from("documents_registry")
    .update({
      title: extracted.suggested_title,
      document_type: extracted.document_type,
      document_date: extracted.document_date,
      metadata: {
        ...existingMeta,
        summary: extracted.summary,
        tags: extracted.tags,
        origin_label: extracted.origin_label ?? null,
        last_regenerated_at: new Date().toISOString(),
        ai_status: input.allowScanUpload ? "consented" : (existingMeta.ai_status === "needs_consent" ? "anonymized" : existingMeta.ai_status ?? null),
        regeneration_mode: input.mode,
        extraction_model: EXTRACTION_MODEL,
        backfill_mode: gate.isBackfill,
        backfill_age_months: gate.ageMonths,
      },
    })
    .eq("id", input.documentId)
    .eq("family_id", admin.familyId);

  // Re-ingest clinical measurements (idempotent via unique partial index).
  const driveFileId = (existingMeta.drive_file_id as string | undefined) ?? "";
  await insertMeasurements({
    familyId: admin.familyId,
    documentId: input.documentId,
    driveFileId,
    originLabel: extracted.origin_label ?? null,
    documentDate: extracted.document_date,
    measurements: extracted.measurements ?? [],
  });

  // 4. Reconcile future_timeline_items
  let matched = 0;
  let inserted = 0;
  let orphaned = 0;
  let deletedHard = 0;

  // In backfill mode we never want to re-insert future items — they would
  // be stale. Soft-delete any orphans in hard mode, but skip the insert.
  const effectiveFutureItems = gate.allowFutureItems ? extracted.future_items : [];

  if (input.mode === "hard") {
    const { data: del } = await client
      .from("future_timeline_items")
      .update({ is_deleted: true, updated_by: admin.userId })
      .eq("family_id", admin.familyId)
      .eq("source_document_id", input.documentId)
      .eq("is_deleted", false)
      .select("id");
    deletedHard = (del ?? []).length;

    if (effectiveFutureItems.length > 0) {
      const rows = effectiveFutureItems.map((item) => ({
        family_id: admin.familyId,
        title: item.title.slice(0, 200),
        notes: item.notes ?? null,
        kind: item.kind,
        priority: item.priority,
        due_date: item.due_date ?? null,
        due_time: item.due_time ?? null,
        status: "pending",
        tags: ["from-document", ...extracted.tags].slice(0, 8),
        source_document_id: input.documentId,
        metadata: { source: "regenerate_hard", source_document_id: input.documentId },
      }));
      const { data: ins } = await client
        .from("future_timeline_items")
        .insert(rows)
        .select("id");
      inserted = (ins ?? []).length;
    }
  } else {
    // SOFT merge
    const { data: existing } = await client
      .from("future_timeline_items")
      .select(
        "id, title, notes, kind, priority, status, due_date, due_time, resolution_storage_path, metadata",
      )
      .eq("family_id", admin.familyId)
      .eq("source_document_id", input.documentId)
      .eq("is_deleted", false);

    const existingRows = (existing ?? []) as any[];
    const existingByKey = new Map<string, any>();
    for (const e of existingRows) existingByKey.set(matchKey(e), e);
    const usedIds = new Set<string>();

    for (const fresh of effectiveFutureItems) {
      const freshKey = matchKey({
        kind: fresh.kind,
        due_date: fresh.due_date ?? null,
        due_time: fresh.due_time ?? null,
        title: fresh.title,
      });
      let match: any = existingByKey.get(freshKey);
      if (match && usedIds.has(match.id)) match = null;
      if (!match) {
        // fuzzy: same kind + same due_date + Levenshtein <= 4
        for (const e of existingRows) {
          if (usedIds.has(e.id)) continue;
          if (e.kind !== fresh.kind) continue;
          if ((e.due_date ?? null) !== (fresh.due_date ?? null)) continue;
          if (levenshtein(normalizeTitle(e.title), normalizeTitle(fresh.title)) <= 4) {
            match = e;
            break;
          }
        }
      }

      if (match) {
        usedIds.add(match.id);
        matched += 1;
        const isLocked =
          match.status === "completed" || !!match.resolution_storage_path;
        const patch: Record<string, unknown> = {
          title: fresh.title.slice(0, 200),
          notes: fresh.notes ?? null,
          kind: fresh.kind,
          due_time: fresh.due_time ?? null,
          updated_by: admin.userId,
        };
        if (match.priority === "normal") patch.priority = fresh.priority;
        if (!isLocked) patch.due_date = fresh.due_date ?? null;
        await client
          .from("future_timeline_items")
          .update(patch)
          .eq("id", match.id)
          .eq("family_id", admin.familyId);
      } else {
        const { data: ins } = await client
          .from("future_timeline_items")
          .insert({
            family_id: admin.familyId,
            title: fresh.title.slice(0, 200),
            notes: fresh.notes ?? null,
            kind: fresh.kind,
            priority: fresh.priority,
            due_date: fresh.due_date ?? null,
            due_time: fresh.due_time ?? null,
            status: "pending",
            tags: ["from-document", ...extracted.tags].slice(0, 8),
            source_document_id: input.documentId,
            metadata: { source: "regenerate_soft", source_document_id: input.documentId },
          })
          .select("id")
          .single();
        if (ins) inserted += 1;
      }
    }

    // Reconcile unmatched existing rows.
    // - If safe to drop (no resolution + not completed): soft-delete it.
    // - Otherwise: keep but flag and append " (Archiv)" so duplicates are visible.
    for (const e of existingRows) {
      if (usedIds.has(e.id)) continue;
      orphaned += 1;
      const isLocked = e.status === "completed" || !!e.resolution_storage_path;
      const meta = (e.metadata as Record<string, unknown>) ?? {};
      if (!isLocked) {
        await client
          .from("future_timeline_items")
          .update({
            is_deleted: true,
            metadata: { ...meta, orphaned_after_regenerate: true, soft_deleted_reason: "regenerate_orphan" },
            updated_by: admin.userId,
          })
          .eq("id", e.id)
          .eq("family_id", admin.familyId);
      } else {
        const archivedTitle = e.title?.endsWith(" (Archiv)")
          ? e.title
          : `${(e.title ?? "").slice(0, 190)} (Archiv)`;
        await client
          .from("future_timeline_items")
          .update({
            title: archivedTitle,
            metadata: { ...meta, orphaned_after_regenerate: true, kept_due_to_resolution: true },
            updated_by: admin.userId,
          })
          .eq("id", e.id)
          .eq("family_id", admin.familyId);
      }
    }
  }

  // Charge ONLY after the extraction and reconciliation succeeded.
  await chargeFixedFish(admin.familyId, "ocr_extract");

  return {
    ok: true,
    mode: input.mode,
    matched,
    inserted,
    orphaned,
    deletedHard,
    backfillMode: gate.isBackfill,
    backfillAgeMonths: gate.ageMonths,
  };
}
