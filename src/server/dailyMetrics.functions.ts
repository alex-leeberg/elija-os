import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  archiveDailyEntry,
  createNutritionTag,
  listDayEntries,
  upsertMetricEntry,
  upsertNutritionEntry,
} from "./dailyMetrics.server";

const Access = z.object({ accessToken: z.string().min(1) });
const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const ListSchema = Access.extend({
  entryDate: DateStr.optional(),
  includeArchived: z.boolean().optional(),
});

const MetricKindSchema = z.enum(["sleep", "mood", "notes", "bowel"]);

const UpsertMetricSchema = Access.extend({
  entryDate: DateStr,
  metricKind: MetricKindSchema,
  valueNumeric: z.number().min(0).max(100).nullable().optional(),
  valueText: z.string().trim().max(2000).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const UpsertNutritionSchema = Access.extend({
  logDate: DateStr,
  tagKey: z.string().min(1).max(80),
  amount: z.number().min(0).max(100000).nullable().optional(),
  unit: z.string().trim().max(20).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  entryId: z.string().uuid().nullable().optional(),
});

const ArchiveSchema = Access.extend({
  entryId: z.string().uuid(),
  table: z.enum(["daily_metric_entries", "nutrition_log_entries", "health_observations"]),
  archive: z.boolean(),
});

export const listDayEntriesFn = createServerFn({ method: "POST" })
  .inputValidator((d) => ListSchema.parse(d))
  .handler(async ({ data }) =>
    listDayEntries(data.accessToken, data.entryDate, {
      includeArchived: data.includeArchived ?? false,
    }),
  );

export const upsertMetricEntryFn = createServerFn({ method: "POST" })
  .inputValidator((d) => UpsertMetricSchema.parse(d))
  .handler(async ({ data }) =>
    upsertMetricEntry(data.accessToken, {
      entryDate: data.entryDate,
      metricKind: data.metricKind,
      valueNumeric: data.valueNumeric ?? null,
      valueText: data.valueText ?? null,
      metadata: data.metadata,
    }),
  );

export const upsertNutritionEntryFn = createServerFn({ method: "POST" })
  .inputValidator((d) => UpsertNutritionSchema.parse(d))
  .handler(async ({ data }) =>
    upsertNutritionEntry(data.accessToken, {
      logDate: data.logDate,
      tagKey: data.tagKey,
      amount: data.amount ?? null,
      unit: data.unit ?? null,
      notes: data.notes ?? null,
      entryId: data.entryId ?? null,
    }),
  );

export const archiveDailyEntryFn = createServerFn({ method: "POST" })
  .inputValidator((d) => ArchiveSchema.parse(d))
  .handler(async ({ data }) =>
    archiveDailyEntry(data.accessToken, {
      entryId: data.entryId,
      table: data.table,
      archive: data.archive,
    }),
  );

const CreateNutritionTagSchema = Access.extend({
  label: z.string().trim().min(1).max(80),
  category: z.string().trim().max(60).nullable().optional(),
  defaultUnit: z.string().trim().max(20).nullable().optional(),
});

export const createNutritionTagFn = createServerFn({ method: "POST" })
  .inputValidator((d) => CreateNutritionTagSchema.parse(d))
  .handler(async ({ data }) =>
    createNutritionTag(data.accessToken, {
      label: data.label,
      category: data.category ?? null,
      defaultUnit: data.defaultUnit ?? null,
    }),
  );
