import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  archiveFutureItem,
  cancelReminder,
  completeFutureItem,
  createFutureItem,
  listActiveReminders,
  listFutureItems,
  snoozeReminder,
  updateFutureItem,
} from "./futureTimeline.server";

const Iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Time = z.string().regex(/^\d{2}:\d{2}$/);
const Kind = z.enum(["todo", "appointment", "reminder", "milestone"]);
const Priority = z.enum(["low", "normal", "high", "urgent"]);
const Status = z.enum(["pending", "in_progress", "completed", "cancelled"]);

const ListSchema = z.object({
  accessToken: z.string().min(1),
  includeCompleted: z.boolean().optional(),
  limit: z.number().int().min(1).max(200).optional(),
  dueDate: Iso.optional(),
});

export const listFutureItemsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ListSchema.parse(data))
  .handler(async ({ data }) => listFutureItems(data));

const CreateSchema = z.object({
  accessToken: z.string().min(1),
  title: z.string().min(1).max(280),
  notes: z.string().max(4000).nullable().optional(),
  kind: Kind.optional(),
  priority: Priority.optional(),
  dueDate: Iso.nullable().optional(),
  dueTime: Time.nullable().optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
});

export const createFutureItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => CreateSchema.parse(data))
  .handler(async ({ data }) => createFutureItem(data));

const UpdateSchema = z.object({
  accessToken: z.string().min(1),
  itemId: z.string().uuid(),
  patch: z.object({
    title: z.string().min(1).max(280).optional(),
    notes: z.string().max(4000).nullable().optional(),
    kind: Kind.optional(),
    priority: Priority.optional(),
    dueDate: Iso.nullable().optional(),
    dueTime: Time.nullable().optional(),
    status: Status.optional(),
    tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  }),
});

export const updateFutureItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => UpdateSchema.parse(data))
  .handler(async ({ data }) => updateFutureItem(data));

const CompleteSchema = z.object({
  accessToken: z.string().min(1),
  itemId: z.string().uuid(),
});

export const completeFutureItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => CompleteSchema.parse(data))
  .handler(async ({ data }) => completeFutureItem(data));

const ArchiveSchema = z.object({
  accessToken: z.string().min(1),
  itemId: z.string().uuid(),
  archive: z.boolean(),
});

export const archiveFutureItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ArchiveSchema.parse(data))
  .handler(async ({ data }) => archiveFutureItem(data));

const ListActiveRemindersSchema = z.object({
  accessToken: z.string().min(1),
  limit: z.number().int().min(1).max(50).optional(),
});

export const listActiveRemindersFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ListActiveRemindersSchema.parse(data))
  .handler(async ({ data }) => listActiveReminders(data));

const SnoozeReminderSchema = z.object({
  accessToken: z.string().min(1),
  reminderId: z.string().uuid(),
  whenIso: z.string().datetime().nullable().optional(),
  relativeMinutes: z.number().int().min(1).max(60 * 24 * 30).nullable().optional(),
});

export const snoozeReminderFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SnoozeReminderSchema.parse(data))
  .handler(async ({ data }) => snoozeReminder(data));

const CancelReminderSchema = z.object({
  accessToken: z.string().min(1),
  reminderId: z.string().uuid(),
});

export const cancelReminderFn = createServerFn({ method: "POST" })
  .inputValidator((data) => CancelReminderSchema.parse(data))
  .handler(async ({ data }) => cancelReminder(data));
