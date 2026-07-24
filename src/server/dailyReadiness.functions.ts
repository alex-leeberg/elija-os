import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getDailyReadiness } from "./dailyReadiness.server";

const Schema = z.object({
  accessToken: z.string().min(1),
  days: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(31),
});

export const getDailyReadinessFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Schema.parse(data))
  .handler(async ({ data }) => getDailyReadiness(data.accessToken, data.days));
