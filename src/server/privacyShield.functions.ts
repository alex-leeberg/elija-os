import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { addShieldTerm, getShieldStatus, removeShieldTerm } from "./privacyShield.server";

const Token = z.object({ accessToken: z.string().min(1) });

export const getShieldStatusFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.parse(d))
  .handler(async ({ data }) => getShieldStatus(data));

export const addShieldTermFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.extend({ term: z.string().trim().min(2).max(80) }).parse(d))
  .handler(async ({ data }) => addShieldTerm(data));

export const removeShieldTermFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => removeShieldTerm(data));

export const approveScanForAiFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.extend({ documentId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { regenerateDocumentOcr } = await import("./ocr.server");
    await regenerateDocumentOcr({ accessToken: data.accessToken, documentId: data.documentId, mode: "soft", allowScanUpload: true });
    return { ok: true };
  });
