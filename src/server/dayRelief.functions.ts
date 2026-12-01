import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { relieveDay } from "./dayRelief.server";

export const relieveDayFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({
        accessToken: z.string().min(1),
        planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        lighter: z.boolean().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => relieveDay(data.accessToken, data.planDate, { lighter: data.lighter === true }));
