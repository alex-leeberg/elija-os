import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  getLiveBiometricsState,
  getLiveBiometricsDetail,
} from "./biometricsLive.server";

const Schema = z.object({ accessToken: z.string().min(1) });

export const getLiveBiometricsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Schema.parse(data))
  .handler(async ({ data }) => getLiveBiometricsState(data.accessToken));

export const getLiveBiometricsDetailFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Schema.parse(data))
  .handler(async ({ data }) => getLiveBiometricsDetail(data.accessToken));
