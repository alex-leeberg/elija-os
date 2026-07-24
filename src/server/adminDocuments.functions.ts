import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  createAdminDocumentUpload,
  getAdminDocumentsState,
  registerAdminDocument,
} from "./adminDocuments.server";

const AccessTokenSchema = z.object({
  accessToken: z.string().min(1),
});

const CreateUploadSchema = AccessTokenSchema.extend({
  fileName: z.string().min(1).max(180),
  fileSizeBytes: z
    .number()
    .int()
    .positive()
    .max(20 * 1024 * 1024),
  mimeType: z.literal("application/pdf"),
});

const RegisterDocumentSchema = AccessTokenSchema.extend({
  title: z.string().trim().min(1).max(180),
  documentType: z.string().trim().min(1).max(80),
  documentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  storagePath: z.string().min(1).max(500),
  mimeType: z.literal("application/pdf"),
  fileSizeBytes: z
    .number()
    .int()
    .positive()
    .max(20 * 1024 * 1024),
});

export const getAdminDocuments = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => getAdminDocumentsState(data.accessToken));

export const createAdminDocumentUploadUrl = createServerFn({ method: "POST" })
  .inputValidator((data) => CreateUploadSchema.parse(data))
  .handler(async ({ data }) => createAdminDocumentUpload(data.accessToken, data));

export const registerAdminMedicalDocument = createServerFn({ method: "POST" })
  .inputValidator((data) => RegisterDocumentSchema.parse(data))
  .handler(async ({ data }) => registerAdminDocument(data.accessToken, data));
