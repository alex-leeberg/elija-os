import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  archiveTimelineCard,
  getTimelineDay,
  listTimelineDays,
} from "./lifeTimeline.server";

const ListSchema = z.object({
  accessToken: z.string().min(1),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  metricKey: z.string().min(1).optional(),
  includeEmptyDays: z.boolean().optional(),
  limit: z.number().int().min(7).max(366 * 100).optional(),
  futureLookahead: z.number().int().min(0).max(366 * 5).optional(),
  /** Phase 1.3 — Filter Bypass. When a single numeric metric filter is active,
   *  the client sets this to true so the server expands the lookback to the
   *  maximum (5 years) instead of the default 180-day pagination window. This
   *  guarantees every historical day containing that metric is returned, so
   *  the yellow heatmap can evaluate min/max against the full visible set. */
  metricFilterMode: z.boolean().optional(),
});

export const listTimelineDaysFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ListSchema.parse(data))
  .handler(async ({ data }) => listTimelineDays(data));

const DaySchema = z.object({
  accessToken: z.string().min(1),
  dayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  includeArchived: z.boolean().optional(),
});

export const getTimelineDayFn = createServerFn({ method: "POST" })
  .inputValidator((data) => DaySchema.parse(data))
  .handler(async ({ data }) => getTimelineDay(data));

const ArchiveSchema = z.object({
  accessToken: z.string().min(1),
  cardId: z.string().uuid(),
  cardKind: z.enum(["document", "logbook", "nutrition", "health", "plan"]),
  archive: z.boolean(),
});

export const archiveTimelineCardFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ArchiveSchema.parse(data))
  .handler(async ({ data }) => archiveTimelineCard(data));
