import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getLiveDashboardState } from "./adminLive.server";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

export const getLiveDashboardStateFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => getLiveDashboardState(data.accessToken));
