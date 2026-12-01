import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  dismissAllKidMessages,
  dismissKidMessage,
  getKidMessageAudio,
  listKidMessages,
} from "./kidMessages.server";

const Access = z.object({ accessToken: z.string().min(1) });

export const listKidMessagesFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    Access.extend({ dayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish() }).parse(d),
  )
  .handler(async ({ data }) => listKidMessages(data.accessToken, data.dayKey ?? null));


export const dismissKidMessageFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.extend({ messageId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => dismissKidMessage(data.accessToken, data.messageId));

export const dismissAllKidMessagesFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => dismissAllKidMessages(data.accessToken));

export const getKidMessageAudioFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.extend({ messageId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => getKidMessageAudio(data.accessToken, data.messageId));
