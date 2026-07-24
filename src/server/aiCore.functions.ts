import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { listCoreHistory, publishCore } from "./aiCore.server";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

const ListSchema = AccessTokenSchema.extend({
  limit: z.number().int().min(1).max(50).optional(),
});

const PublishSchema = AccessTokenSchema.extend({
  name: z.string().trim().min(1).max(80),
  coreDirective: z.string().trim().min(40).max(6000),
  changeNote: z.string().trim().max(500).optional().nullable(),
});

export const listAiCoreHistoryFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ListSchema.parse(data))
  .handler(async ({ data }) => listCoreHistory(data));

export const publishAiCoreFn = createServerFn({ method: "POST" })
  .inputValidator((data) => PublishSchema.parse(data))
  .handler(async ({ data }) => publishCore(data));
