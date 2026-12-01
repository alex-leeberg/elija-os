import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getDayRolloverState, setLiveDayOverride } from "./dayRollover.server";

const DayKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const getDayRolloverStateFn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ accessToken: z.string().min(1) }).parse(input))
  .handler(async ({ data }) => getDayRolloverState(data.accessToken));

export const setLiveDayOverrideFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        accessToken: z.string().min(1),
        overrideDate: DayKeySchema.nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => setLiveDayOverride(data.accessToken, data.overrideDate));
