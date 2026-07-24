import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { forceResyncDeviceSymbolsState } from "./adminMaintenance.server";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

export const forceResyncDeviceSymbols = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => forceResyncDeviceSymbolsState(data.accessToken));
