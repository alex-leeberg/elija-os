import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  createLifeEvent,
  deleteLifeEvent,
  listLifeEvents,
} from "./lifeEvents.server";

const Access = z.object({ accessToken: z.string().min(1) });

export const listLifeEventsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => listLifeEvents(data.accessToken));

const CreateSchema = Access.extend({
  title: z.string().trim().min(1).max(200),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const createLifeEventFn = createServerFn({ method: "POST" })
  .inputValidator((d) => CreateSchema.parse(d))
  .handler(async ({ data }) =>
    createLifeEvent(data.accessToken, { title: data.title, occurredOn: data.occurredOn }),
  );

const DeleteSchema = Access.extend({ eventId: z.string().uuid() });

export const deleteLifeEventFn = createServerFn({ method: "POST" })
  .inputValidator((d) => DeleteSchema.parse(d))
  .handler(async ({ data }) => {
    await deleteLifeEvent(data.accessToken, data.eventId);
    return { ok: true } as const;
  });
