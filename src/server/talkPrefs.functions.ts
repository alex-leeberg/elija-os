import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Token = z.object({ accessToken: z.string().min(1) });
const Scope = z.enum(["family", "global"]);
const SlotKey = z.string().min(3).max(100);
const Locale = z.enum(["de", "en"]);

export const getTalkBoardPrefsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Token.parse(data))
  .handler(async ({ data }) => {
    const { getTalkBoardPrefs } = await import("./talkPrefs.server");
    return getTalkBoardPrefs(data.accessToken);
  });

export const setTalkSlotVisibilityFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ slotKey: SlotKey, hidden: z.boolean(), scope: Scope }).parse(data),
  )
  .handler(async ({ data }) => {
    const { setTalkSlotVisibility } = await import("./talkPrefs.server");
    return setTalkSlotVisibility(data.accessToken, data);
  });

export const setTalkSlotEnergyFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      slotKey: SlotKey,
      points: z.number().int().min(-30).max(30).nullable(),
      scope: Scope,
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { setTalkSlotEnergy } = await import("./talkPrefs.server");
    return setTalkSlotEnergy(data.accessToken, data);
  });

export const reorderTalkSlotsFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ slotKeys: z.array(SlotKey).max(60), scope: Scope }).parse(data),
  )
  .handler(async ({ data }) => {
    const { reorderTalkSlots } = await import("./talkPrefs.server");
    return reorderTalkSlots(data.accessToken, data);
  });

export const resetTalkSlotOrderFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ slotKeys: z.array(SlotKey).max(60), scope: Scope }).parse(data),
  )
  .handler(async ({ data }) => {
    const { resetTalkSlotOrder } = await import("./talkPrefs.server");
    return resetTalkSlotOrder(data.accessToken, data);
  });

export const createTalkPhraseFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({
      areaId: z.string().min(3).max(20),
      text: z.string().min(1).max(200),
      locale: Locale,
      scope: Scope,
    }).parse(data),
  )
  .handler(async ({ data }) => {
    const { createTalkPhrase } = await import("./talkPrefs.server");
    return createTalkPhrase(data.accessToken, data);
  });

export const deleteTalkPhraseFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ phraseKey: z.string().min(1).max(80), scope: Scope }).parse(data),
  )
  .handler(async ({ data }) => {
    const { deleteTalkPhrase } = await import("./talkPrefs.server");
    return deleteTalkPhrase(data.accessToken, data);
  });

export const setTalkSlotNightFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ slotKey: SlotKey, available: z.boolean(), scope: Scope }).parse(data),
  )
  .handler(async ({ data }) => {
    const { setTalkSlotNight } = await import("./talkPrefs.server");
    return setTalkSlotNight(data.accessToken, data);
  });

export const setTalkAreaCompactFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    Token.extend({ areaId: z.string().min(1).max(40), compact: z.boolean() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { setTalkAreaCompact } = await import("./talkPrefs.server");
    return setTalkAreaCompact(data.accessToken, data);
  });
