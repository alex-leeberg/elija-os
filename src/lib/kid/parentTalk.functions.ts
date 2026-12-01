import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Token = z.object({ accessToken: z.string().min(1) });
const ItemId = z.string().uuid().nullable();

export const getParentTalkSenderFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.parse(d))
  .handler(async ({ data }) => {
    const m = await import("@/server/parentTalk.server");
    return m.getParentTalkSender(data.accessToken);
  });

export const sendBearAnnouncementFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    Token.extend({
      text: z.string().min(1).max(300),
      activeLabel: z.string().min(1).max(120).nullable(),
      targetLabel: z.string().max(120).nullable(),
      targetIndex: z.number().int().min(0).max(20),
      plannedDayItemId: ItemId,
      promiseKind: z.enum(["timer", "day", "pause"]).nullable().optional(),
      promiseLabel: z.string().max(120).nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const m = await import("@/server/parentTalk.server");
    const { accessToken, ...input } = data;
    return m.sendBearAnnouncement(accessToken, input);
  });

export const sendParentAudioFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    Token.extend({
      base64: z.string().min(10).max(2_500_000),
      mime: z.string().max(60).refine((m) => /^audio\//i.test(m)),
      durationMs: z.number().min(0).max(15_000),
      plannedDayItemId: ItemId,
      caption: z.string().min(1).max(120),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const m = await import("@/server/parentTalk.server");
    const { accessToken, ...input } = data;
    return m.sendParentAudio(accessToken, input);
  });

export const getParentAudioUrlFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.extend({ messageId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const m = await import("@/server/parentTalk.server");
    return m.getParentAudioUrl(data.accessToken, data.messageId);
  });

export const ackParentTalkFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    Token.extend({
      messageId: z.string().uuid(),
      outcome: z.enum(["played", "needs_tap"]),
      reason: z.enum(["blocked", "failed", "unavailable", "tap_mode"]).nullable().optional(),
      device: z.string().max(120).nullable(),
      missingParts: z.array(z.string().max(200)).max(6).nullable().optional(),
      foundParts: z.array(z.string().max(200)).max(6).nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const m = await import("@/server/parentTalk.server");
    const { accessToken, ...input } = data;
    return m.ackParentTalk(accessToken, input);
  });

export const listPendingParentTalkFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.parse(d))
  .handler(async ({ data }) => {
    const m = await import("@/server/parentTalk.server");
    return m.listPendingParentTalk(data.accessToken);
  });

export const listParentAudioHistoryFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.parse(d))
  .handler(async ({ data }) => {
    const m = await import("@/server/parentTalk.server");
    return m.listParentAudioHistory(data.accessToken);
  });

export const setParentAudioFavoriteFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    Token.extend({ messageId: z.string().uuid(), title: z.string().max(120).nullable() }).parse(d),
  )
  .handler(async ({ data }) => {
    const m = await import("@/server/parentTalk.server");
    const { accessToken, ...input } = data;
    return m.setParentAudioFavorite(accessToken, input);
  });

export const resendParentFavoriteFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.extend({ messageId: z.string().uuid(), plannedDayItemId: ItemId }).parse(d))
  .handler(async ({ data }) => {
    const m = await import("@/server/parentTalk.server");
    const { accessToken, ...input } = data;
    return m.resendParentFavorite(accessToken, input);
  });

export const deleteParentAudioFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.extend({ messageId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const m = await import("@/server/parentTalk.server");
    return m.deleteParentAudio(data.accessToken, { messageId: data.messageId });
  });
