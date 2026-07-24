import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  getGrowthObservations,
  type GrowthMetric,
} from "./growthObservations.server";

const Schema = z.object({
  accessToken: z.string().min(1),
  metric: z.enum(["weight", "height"]),
});

export const getGrowthObservationsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Schema.parse(d))
  .handler(async ({ data }) =>
    getGrowthObservations(data.accessToken, data.metric as GrowthMetric),
  );
