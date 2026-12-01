import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { adjustToday } from "./dayAdjust.server";

export const adjustTodayFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({
      accessToken: z.string().min(1),
      planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      dayType: z.enum(["standard", "holiday_home", "holiday_trip", "holiday_transit"]).optional(),
      templateId: z.string().uuid().optional(),
    }).parse(d),
  )
  .handler(async ({ data }) => adjustToday(data.accessToken, { planDate: data.planDate, dayType: data.dayType, templateId: data.templateId }));
