import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { listUnifiedMessages, postWebMessage } from "./unifiedChat.server";

const ListSchema = z.object({
  accessToken: z.string().min(1),
  year: z.number().int().min(1900).max(2200),
  limit: z.number().int().min(1).max(200).optional(),
  beforeOccurredAt: z.string().datetime().nullable().optional(),
});

const ClientContextSchema = z
  .object({
    route: z.string().max(200).optional(),
    view: z.string().max(40).optional(),
    focusDate: z.string().max(40).nullable().optional(),
    selectedItemId: z.string().max(80).nullable().optional(),
    viewportTs: z.string().max(40).optional(),
  })
  .partial()
  .optional();

const PostSchema = z.object({
  accessToken: z.string().min(1),
  body: z.string().min(1).max(4000),
  clientContext: ClientContextSchema,
});

export const listUnifiedMessagesFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ListSchema.parse(data))
  .handler(async ({ data }) => listUnifiedMessages(data));

export const postWebMessageFn = createServerFn({ method: "POST" })
  .inputValidator((data) => PostSchema.parse(data))
  .handler(async ({ data }) => postWebMessage(data));
