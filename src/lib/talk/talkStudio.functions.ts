import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
const Base = z.object({ accessToken: z.string().min(1), slotKey: z.string().min(3).max(100), locale: z.enum(["de", "en"]), scope: z.enum(["family", "global"]).default("family") });
export const StudioSave = Base.extend({ text: z.string().min(1).max(120), label: z.string().min(1).max(80), areaId: z.enum(["feeling", "body", "food", "wish", "people", "topic", "wrong", "repair"]), night: z.boolean(), energy: z.union([z.literal(-30), z.literal(-18), z.literal(-9), z.literal(0), z.literal(9), z.literal(18), z.literal(30)]), publish: z.boolean(), duplicateFrom: z.string().max(100).nullish() });
export const getTalkStudioFn = createServerFn({ method: "POST" }).inputValidator((data) => Base.extend({ fallbackText: z.string().max(200).nullish() }).parse(data)).handler(async ({ data }) => {
  const { getTalkStudio } = await import("./talkStudio.server");
  return getTalkStudio(data);
});
export const saveTalkStudioFn = createServerFn({ method: "POST" }).inputValidator((data) => StudioSave.parse(data)).handler(async ({ data }) => {
  const { saveTalkStudio } = await import("./talkStudio.server");
  return saveTalkStudio(data);
});
export const discardTalkStudioFn = createServerFn({ method: "POST" }).inputValidator((data) => Base.parse(data)).handler(async ({ data }) => {
  const { discardTalkStudio } = await import("./talkStudio.server");
  return discardTalkStudio(data);
});
export const getTalkStudioVoiceFn = createServerFn({ method: "POST" }).inputValidator((data) => Base.extend({ text: z.string().min(1).max(120) }).parse(data)).handler(async ({ data }) => {
  const { getTalkStudioVoice } = await import("@/server/voice.server");
  return getTalkStudioVoice(data.accessToken, data);
});
export const recordTalkStudioVoiceFn = createServerFn({ method: "POST" }).inputValidator((data) => Base.extend({ text: z.string().min(1).max(120), speaker: z.enum(["child", "bear"]), pronunciation: z.string().max(120).nullish(), overwrite: z.boolean() }).parse(data)).handler(async ({ data }) => {
  const { recordTalkStudioVoice } = await import("@/server/voice.server");
  return recordTalkStudioVoice(data.accessToken, data);
});
export const restoreTalkStudioVoiceFn = createServerFn({ method: "POST" }).inputValidator((data) => Base.extend({ text: z.string().min(1).max(120), speaker: z.enum(["child", "bear"]) }).parse(data)).handler(async ({ data }) => {
  const { restoreTalkStudioVoice } = await import("@/server/voice.server");
  return restoreTalkStudioVoice(data.accessToken, data);
});
export const talkStudioBatchFn = createServerFn({ method: "POST" }).inputValidator((data) => Base.extend({ setIds: z.array(z.string().uuid()).min(1).max(20), description: z.string().min(3).max(600), modelKey: z.string().max(80), start: z.boolean() }).parse(data)).handler(async ({ data }) => {
  const { talkStudioBatch } = await import("./talkStudio.server");
  return talkStudioBatch(data);
});
