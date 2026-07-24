import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  acknowledgeAgentNotification,
  listAgentNotifications,
} from "./agentNotifications.server";

const ListSchema = z.object({
  accessToken: z.string().min(1),
  limit: z.number().int().min(1).max(200).optional(),
  onlyUnack: z.boolean().optional(),
});

export const listAgentNotificationsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ListSchema.parse(data))
  .handler(async ({ data }) =>
    listAgentNotifications(data.accessToken, {
      limit: data.limit,
      onlyUnack: data.onlyUnack,
    }),
  );

const AckSchema = z.object({
  accessToken: z.string().min(1),
  notificationId: z.string().uuid(),
});

export const acknowledgeAgentNotificationFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AckSchema.parse(data))
  .handler(async ({ data }) =>
    acknowledgeAgentNotification(data.accessToken, data.notificationId),
  );
