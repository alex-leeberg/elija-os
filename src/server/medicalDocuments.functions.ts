import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  archiveFutureItem,
  createFutureItemResolutionUploadUrl,
  getMedicalDocumentBundle,
  listArchivedFutureItemsForDocument,
  listFutureItemsByDayRange,
  markFutureItemResolved,
  refineFutureItemDraft,
  saveDocumentPersonalNotes,
} from "./medicalDocuments.server";

const Iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const BundleSchema = z.object({
  accessToken: z.string().min(1),
  documentId: z.string().uuid(),
});

export const getMedicalDocumentBundleFn = createServerFn({ method: "POST" })
  .inputValidator((data) => BundleSchema.parse(data))
  .handler(async ({ data }) => getMedicalDocumentBundle(data.accessToken, data.documentId));

const RangeSchema = z.object({
  accessToken: z.string().min(1),
  fromDate: Iso,
  toDate: Iso,
});

export const listFutureItemsByDayFn = createServerFn({ method: "POST" })
  .inputValidator((data) => RangeSchema.parse(data))
  .handler(async ({ data }) => listFutureItemsByDayRange(data));

const RefineSchema = z.object({
  accessToken: z.string().min(1),
  itemId: z.string().uuid(),
  draft: z.string().min(1).max(8000),
  model: z.string().max(80).nullable().optional(),
});

export const refineFutureItemDraftFn = createServerFn({ method: "POST" })
  .inputValidator((data) => RefineSchema.parse(data))
  .handler(async ({ data }) => refineFutureItemDraft(data));

const ResolutionUploadSchema = z.object({
  accessToken: z.string().min(1),
  itemId: z.string().uuid(),
  fileName: z.string().min(1).max(200),
  mimeType: z.string().min(1).max(120),
});

export const createFutureItemResolutionUploadFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ResolutionUploadSchema.parse(data))
  .handler(async ({ data }) => createFutureItemResolutionUploadUrl(data));

const ResolutionSaveSchema = z.object({
  accessToken: z.string().min(1),
  itemId: z.string().uuid(),
  storagePath: z.string().min(1).max(500),
});

export const markFutureItemResolvedFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ResolutionSaveSchema.parse(data))
  .handler(async ({ data }) => markFutureItemResolved(data));

const NotesSchema = z.object({
  accessToken: z.string().min(1),
  documentId: z.string().uuid(),
  notes: z.string().max(20000),
});

export const saveDocumentPersonalNotesFn = createServerFn({ method: "POST" })
  .inputValidator((data) => NotesSchema.parse(data))
  .handler(async ({ data }) => saveDocumentPersonalNotes(data));

const ArchiveSchema = z.object({
  accessToken: z.string().min(1),
  itemId: z.string().uuid(),
  archive: z.boolean(),
});

export const archiveFutureItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ArchiveSchema.parse(data))
  .handler(async ({ data }) => archiveFutureItem(data));

const ListArchivedSchema = z.object({
  accessToken: z.string().min(1),
  documentId: z.string().uuid(),
});

export const listArchivedFutureItemsForDocumentFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ListArchivedSchema.parse(data))
  .handler(async ({ data }) => listArchivedFutureItemsForDocument(data));
