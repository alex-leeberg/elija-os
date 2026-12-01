import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  ensureTalkClips,
  ensureVoiceClips,
  getTalkVoiceStatus,

  getVoiceManifest,
  getVoiceSettings,
  previewVoice,
  repairTalkVoice,
  saveVoiceSettings,
  speakChildIntent,
  speakTalkPhrase,
} from "./voice.server";

const Token = z.object({ accessToken: z.string().min(1) });
const Locale = z.enum(["de", "en"]);

export const getVoiceSettingsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => getVoiceSettings(data.accessToken));

export const saveVoiceSettingsFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      voiceEnabled: z.boolean().optional(),
      autoAnnounce: z.boolean().optional(),
      tapToSpeak: z.boolean().optional(),
      childTalker: z.boolean().optional(),
      childVoiceId: z.string().min(1).max(64).optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { accessToken, ...patch } = data;
    return saveVoiceSettings(accessToken, patch);
  });

export const getVoiceManifestFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ locale: Locale }).parse(data))
  .handler(async ({ data }) => getVoiceManifest(data.accessToken, { locale: data.locale }));

export const ensureVoiceClipsFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      locale: Locale,
      labels: z.array(z.string().min(1).max(120)).max(40),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    ensureVoiceClips(data.accessToken, { labels: data.labels, locale: data.locale }),
  );

export const speakChildIntentFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      locale: Locale,
      kind: z.enum(["refuse", "pause", "continue", "help", "delay", "want", "ate", "notAte", "drank", "notDrank", "tookMedicine", "notTookMedicine"]),
      label: z.string().min(1).max(120),
      excludePushEndpoint: z.string().max(600).nullable().optional(),
      plannedDayItemId: z.string().uuid().nullable().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    speakChildIntent(data.accessToken, {
      kind: data.kind,
      label: data.label,
      locale: data.locale,
      excludePushEndpoint: data.excludePushEndpoint ?? null,
      plannedDayItemId: data.plannedDayItemId ?? null,
    }),
  );

export const previewVoiceFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      locale: Locale,
      voiceId: z.string().min(1).max(64),
      speaker: z.enum(["bear", "child"]),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    previewVoice(data.accessToken, {
      voiceId: data.voiceId,
      speaker: data.speaker,
      locale: data.locale,
    }),
  );

export const speakTalkPhraseFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      locale: Locale,
      phraseId: z.string().min(3).max(100),
      eventId: z.string().uuid(),
      plannedDayItemId: z.string().uuid().nullable().optional(),
      excludePushEndpoint: z.string().max(600).nullable().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    speakTalkPhrase(data.accessToken, {
      // The wording table is the gate: an unknown id simply produces nothing.
      phraseId: data.phraseId as Parameters<typeof speakTalkPhrase>[1]["phraseId"],
      locale: data.locale,
      eventId: data.eventId,
      plannedDayItemId: data.plannedDayItemId ?? null,
      excludePushEndpoint: data.excludePushEndpoint ?? null,
    }),
  );

export const ensureTalkClipsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ locale: Locale }).parse(data))
  .handler(async ({ data }) => ensureTalkClips(data.accessToken, { locale: data.locale }));

/** Read-only: which talker sentences already have a stored clip. */
export const getTalkVoiceStatusFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ locale: Locale }).parse(data))
  .handler(async ({ data }) => getTalkVoiceStatus(data.accessToken, { locale: data.locale }));

/** Creates only the missing fixed, family-fed and own Talker sentences. */
export const repairTalkVoiceFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ locale: Locale }).parse(data))
  .handler(async ({ data }) => repairTalkVoice(data.accessToken, { locale: data.locale }));

/** Records exactly one Talker sentence — "Aufnehmen" / "Neu aufnehmen". */
export const recordTalkSentenceFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ locale: Locale, slotKey: z.string().min(3).max(100) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { recordTalkSentence } = await import("./voice.server");
    return recordTalkSentence(data.accessToken, { slotKey: data.slotKey, locale: data.locale });
  });



/** A child sentence without parent message: eating/medicine answers, and prewarming "Ich möchte X" sounds. */
export const ensureChildSentenceFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      locale: Locale,
      kind: z.enum(["ate", "notAte", "drank", "notDrank", "tookMedicine", "notTookMedicine", "want"]),
      label: z.string().min(1).max(120),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { ensureChildSentence } = await import("./voice.server");
    return ensureChildSentence(data.accessToken, {
      kind: data.kind,
      label: data.label,
      locale: data.locale,
    });
  });

export const ensurePromiseLineFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ locale: Locale, speaker: z.enum(["bear", "child"]), text: z.string().min(1).max(220) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { ensurePromiseLine } = await import("./voice.server");
    return ensurePromiseLine(data.accessToken, { text: data.text, speaker: data.speaker, locale: data.locale });
  });

export const recordPromiseChatFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      joyText: z.string().min(1).max(220), bearText: z.string().min(1).max(220),
      promiseId: z.string().uuid(), label: z.string().max(120),
      plannedDayItemId: z.string().uuid().nullable().optional(), eventId: z.string().min(1).max(80),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { recordPromiseChat } = await import("./voice.server");
    return recordPromiseChat(data.accessToken, data);
  });

export const getVoiceCockpitDataFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ locale: Locale, scope: z.enum(["family", "standard"]).optional() }).parse(data))
  .handler(async ({ data }) => {
    const { getVoiceCockpitData } = await import("./voice.server");
    return getVoiceCockpitData(data.accessToken, { locale: data.locale, scope: data.scope });
  });

export const recordVoiceCockpitSingleFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ conceptId: z.string().uuid(), locale: Locale, scope: z.enum(["family", "standard"]).optional() }).parse(data))
  .handler(async ({ data }) => {
    const { recordVoiceCockpitSingle } = await import("./voice.server");
    return recordVoiceCockpitSingle(data.accessToken, { conceptId: data.conceptId, locale: data.locale, scope: data.scope });
  });

export const recordVoiceCockpitMissingFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ locale: Locale, scope: z.enum(["family", "standard"]).optional(), limit: z.number().int().min(1).max(25).optional() }).parse(data))
  .handler(async ({ data }) => {
    const { recordVoiceCockpitMissing } = await import("./voice.server");
    return recordVoiceCockpitMissing(data.accessToken, { locale: data.locale, scope: data.scope, limit: data.limit });
  });

export const getActivityVoiceDetailsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ conceptId: z.string().uuid(), locale: Locale }).parse(data))
  .handler(async ({ data }) => {
    const { getActivityVoiceDetails } = await import("./voice.server");
    return getActivityVoiceDetails(data.accessToken, { conceptId: data.conceptId, locale: data.locale });
  });

export const reRecordActivityVoiceFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      conceptId: z.string().uuid(),
      locale: Locale,
      scope: z.enum(["family", "standard"]).optional(),
      target: z.enum(["both", "child", "bear"]).optional(),
      pronunciationOverride: z.string().max(120).nullable().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { reRecordActivityVoice } = await import("./voice.server");
    return reRecordActivityVoice(data.accessToken, {
      conceptId: data.conceptId,
      locale: data.locale,
      scope: data.scope,
      target: data.target,
      pronunciationOverride: data.pronunciationOverride ?? null,
    });
  });

export const restoreActivityVoiceBackupFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.extend({ conceptId: z.string().uuid(), locale: Locale }).parse(data))
  .handler(async ({ data }) => {
    const { restoreActivityVoiceBackup } = await import("./voice.server");
    return restoreActivityVoiceBackup(data.accessToken, { conceptId: data.conceptId, locale: data.locale });
  });
