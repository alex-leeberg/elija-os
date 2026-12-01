import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  cloneChildVoice,
  deleteChildVoice,
  deleteChildVoiceSample,
  getChildVoiceState,
  giveChildVoiceConsent,
  markChildVoiceIntroSeen,
  previewChildVoiceLine,
  recordAllWithChildVoice,
  resetChildVoiceSamples,
  saveChildVoiceSample,
} from "./childVoice.server";

const Token = z.object({ accessToken: z.string().min(1) });
const Locale = z.enum(["de", "en"]);

export const getChildVoiceStateFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => getChildVoiceState(data.accessToken));

export const markChildVoiceIntroSeenFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => markChildVoiceIntroSeen(data.accessToken));

export const giveChildVoiceConsentFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ accepted: z.boolean() }).parse(data))
  .handler(async ({ data }) =>
    giveChildVoiceConsent(data.accessToken, { accepted: data.accepted }),
  );

export const saveChildVoiceSampleFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      // ~10 MB of base64 keeps a minute of speech with room to spare.
      audioBase64: z.string().min(100).max(14_000_000),
      contentType: z.string().min(3).max(80),
      seconds: z.number().min(0).max(600),
      source: z.enum(["record", "upload", "repeat"]),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    saveChildVoiceSample(data.accessToken, {
      audioBase64: data.audioBase64,
      contentType: data.contentType,
      seconds: data.seconds,
      source: data.source,
    }),
  );

export const deleteChildVoiceSampleFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ path: z.string().min(1).max(400) }).parse(data))
  .handler(async ({ data }) => deleteChildVoiceSample(data.accessToken, { path: data.path }));

export const resetChildVoiceSamplesFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => resetChildVoiceSamples(data.accessToken));

export const cloneChildVoiceFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ locale: Locale }).parse(data))
  .handler(async ({ data }) => cloneChildVoice(data.accessToken, { locale: data.locale }));

export const previewChildVoiceLineFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ locale: Locale, kind: z.enum(["refuse", "want"]) }).parse(data),
  )
  .handler(async ({ data }) =>
    previewChildVoiceLine(data.accessToken, { locale: data.locale, kind: data.kind }),
  );

export const recordAllWithChildVoiceFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => recordAllWithChildVoice(data.accessToken));

export const deleteChildVoiceFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => deleteChildVoice(data.accessToken));
