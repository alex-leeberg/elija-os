import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Token = z.object({ accessToken: z.string().min(1) });
const Locale = z.enum(["de", "en"]);
const Scope = z.enum(["family", "global"]);
const PhraseId = z.string().min(3).max(100);

/** Read-only labels for the child's tiles and the parents' board. */
export const getTalkWordingMapFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ locale: Locale }).parse(data))
  .handler(async ({ data }) => {
    const { getTalkWordingMap } = await import("./talkWording.server");
    return getTalkWordingMap(data.accessToken, { locale: data.locale });
  });

export const listTalkWordingsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ phraseId: PhraseId, locale: Locale, fallbackText: z.string().max(200).nullish() }).parse(data))
  .handler(async ({ data }) => {
    const { listTalkWordings } = await import("./talkWording.server");
    return listTalkWordings(data.accessToken, {
      phraseId: data.phraseId,
      locale: data.locale,
      fallbackText: data.fallbackText ?? null,
    });
  });

export const saveTalkWordingFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      phraseId: PhraseId,
      locale: Locale,
      scope: Scope,
      text: z.string().max(200),
      fallbackText: z.string().max(200).nullish(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { saveTalkWording } = await import("./talkWording.server");
    return saveTalkWording(data.accessToken, {
      phraseId: data.phraseId,
      locale: data.locale,
      scope: data.scope,
      text: data.text,
      fallbackText: data.fallbackText ?? null,
    });
  });

export const activateTalkWordingFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      phraseId: PhraseId,
      locale: Locale,
      scope: Scope,
      text: z.string().max(200),
      fallbackText: z.string().max(200).nullish(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { activateTalkWording } = await import("./talkWording.server");
    return activateTalkWording(data.accessToken, {
      phraseId: data.phraseId,
      locale: data.locale,
      scope: data.scope,
      text: data.text,
      fallbackText: data.fallbackText ?? null,
    });
  });
