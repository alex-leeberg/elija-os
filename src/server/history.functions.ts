import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { listFamilyEvents } from "./history.server";

const ListSchema = z.object({
  accessToken: z.string().min(1),
  beforeOccurredAt: z.string().datetime().nullable().optional(),
  limit: z.number().int().min(1).max(200).optional(),
});

export const listFamilyEventsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ListSchema.parse(data))
  .handler(async ({ data }) => listFamilyEvents(data));
