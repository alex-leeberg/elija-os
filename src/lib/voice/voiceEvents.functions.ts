import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Token = z.object({ accessToken: z.string().min(1) });
const short = (n: number) => z.string().max(n).nullable();

const Event = z.object({
  deviceId: z.string().min(1).max(80),
  deviceLabel: short(80),
  view: z.enum(["kid", "parent"]),
  kind: z.string().min(1).max(40),
  source: short(40),
  trigger: short(40),
  itemId: z.string().uuid().nullable(),
  text: short(400),
  outcome: z.string().min(1).max(40),
  reason: short(200),
  occurredAt: z.string().datetime(),
  origin: short(40).optional(),
  targets: z.array(z.string().max(80)).max(10).nullable().optional(),
  clientEventId: z.string().uuid().optional(),
});

export const recordVoiceEventsFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ accessToken: z.string().min(1).nullable(), deviceToken: z.string().min(8).max(256).nullable(), events: z.array(Event).max(100) })
      .refine((v) => v.accessToken || v.deviceToken)
      .parse(d),
  )
  .handler(async ({ data }) => {
    const m = await import("@/server/voiceEvents.server");
    return m.recordVoiceEvents({ accessToken: data.accessToken, deviceToken: data.deviceToken }, data.events);
  });

export const listVoiceEventsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Token.parse(d))
  .handler(async ({ data }) => {
    const m = await import("@/server/voiceEvents.server");
    return m.listVoiceEvents(data.accessToken);
  });
