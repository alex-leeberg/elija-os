import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Token = z.object({ accessToken: z.string().min(1) });
const Scope = z.enum(["family", "global"]);
const SlotKey = z.string().min(3).max(100);
/** Which theme a picture belongs to; `null`/absent = "counts for every theme". */
const ThemeId = z.string().uuid().nullish();


export const listTalkSymbolsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => {
    const { listTalkSymbols } = await import("./talkSymbols.server");
    return listTalkSymbols(data.accessToken);
  });

export const getTalkSymbolMapFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => {
    const { getTalkSymbolMap } = await import("./talkSymbols.server");
    return getTalkSymbolMap(data.accessToken);
  });

export const setTalkThemeFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ symbolSetId: ThemeId }).parse(data))
  .handler(async ({ data }) => {
    const { setTalkTheme } = await import("./talkSymbols.server");
    return setTalkTheme(data.accessToken, data.symbolSetId ?? null);
  });

export const createTalkSymbolUploadFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ slotKey: SlotKey, scope: Scope, fileName: z.string().min(1).max(160) }).parse(
      data,
    ),
  )
  .handler(async ({ data }) => {
    const { createTalkSymbolUpload } = await import("./talkSymbols.server");
    return createTalkSymbolUpload(data.accessToken, data);
  });

export const saveTalkSymbolFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      slotKey: SlotKey,
      scope: Scope,
      symbolSetId: ThemeId,
      storagePath: z.string().min(3).max(400),
      altText: z.string().min(1).max(300),
      contentType: z.enum(["ai_based", "personal_photo"]),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { saveTalkSymbol } = await import("./talkSymbols.server");
    return saveTalkSymbol(data.accessToken, data);
  });

/** Reuse a picture this place already has in another picture world — no upload,
 *  no AI, no credits: the same stored file is filed a second time. */
export const assignTalkSymbolFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      slotKey: SlotKey,
      from: z.object({ scope: Scope, symbolSetId: ThemeId }),
      to: z.object({ scope: Scope, symbolSetId: ThemeId }),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { assignTalkSymbol } = await import("./talkSymbols.server");
    return assignTalkSymbol(data.accessToken, data);
  });

export const deleteTalkSymbolFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ slotKey: SlotKey, scope: Scope, symbolSetId: ThemeId }).parse(data),
  )
  .handler(async ({ data }) => {
    const { deleteTalkSymbol } = await import("./talkSymbols.server");
    return deleteTalkSymbol(data.accessToken, data);
  });

export const generateTalkSymbolFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      slotKey: SlotKey,
      scope: Scope,
      symbolSetId: ThemeId,
      description: z.string().min(3).max(600),
      modelKey: z.string().max(80).nullable().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { generateTalkSymbol } = await import("./talkSymbols.server");
    return generateTalkSymbol(data.accessToken, data);
  });

