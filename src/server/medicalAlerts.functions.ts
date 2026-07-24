import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  acknowledgeMedicalAlert,
  listPendingMedicalAlerts,
} from "./medicalAlerts.server";

const Access = z.object({ accessToken: z.string().min(1) });
const WithId = Access.extend({ proposalId: z.string().uuid() });

export const listMedicalAlertsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => listPendingMedicalAlerts(data.accessToken));

export const acknowledgeMedicalAlertFn = createServerFn({ method: "POST" })
  .inputValidator((d) => WithId.parse(d))
  .handler(async ({ data }) => acknowledgeMedicalAlert(data));
