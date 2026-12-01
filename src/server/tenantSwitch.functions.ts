import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { listTenantOptions, setActiveTenant } from "./tenantSwitch.server";

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });
const SwitchSchema = AccessTokenSchema.extend({ familyId: z.string().uuid() });

export const getTenantOptions = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => listTenantOptions(data.accessToken));

export const switchActiveTenant = createServerFn({ method: "POST" })
  .inputValidator((data) => SwitchSchema.parse(data))
  .handler(async ({ data }) => setActiveTenant(data.accessToken, data.familyId));
