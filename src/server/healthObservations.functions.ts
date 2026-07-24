import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  getLatestBowelObservation,
  getLatestHealthObservation,
  upsertBowelObservation,
  upsertHealthObservation,
  type HealthMetricKey,
} from "./healthObservations.server";


const Schema = z.object({
  accessToken: z.string().min(1),
  metricKey: z.enum(["weight", "height", "head_circumference"]),
  valueNumeric: z.number().positive().max(1000),
  unit: z.string().trim().max(20).nullable().optional(),
  observedAt: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const upsertHealthObservationFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Schema.parse(d))
  .handler(async ({ data }) =>
    upsertHealthObservation(data.accessToken, {
      metricKey: data.metricKey as HealthMetricKey,
      valueNumeric: data.valueNumeric,
      unit: data.unit ?? null,
      observedAt: data.observedAt ?? null,
      notes: data.notes ?? null,
    }),
  );

const BowelSchema = z.object({
  accessToken: z.string().min(1),
  consistency: z.enum(["soft", "normal", "hard"]),
  observedAt: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const upsertBowelObservationFn = createServerFn({ method: "POST" })
  .inputValidator((d) => BowelSchema.parse(d))
  .handler(async ({ data }) =>
    upsertBowelObservation(data.accessToken, {
      consistency: data.consistency,
      observedAt: data.observedAt ?? null,
      notes: data.notes ?? null,
    }),
  );

const LatestBowelSchema = z.object({
  accessToken: z.string().min(1),
  dayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const getLatestBowelObservationFn = createServerFn({ method: "POST" })
  .inputValidator((d) => LatestBowelSchema.parse(d))
  .handler(async ({ data }) =>
    getLatestBowelObservation(data.accessToken, data.dayDate),
  );

const LatestHealthSchema = z.object({
  accessToken: z.string().min(1),
  metricKey: z.enum(["weight", "height", "head_circumference"]),
});

export const getLatestHealthObservationFn = createServerFn({ method: "POST" })
  .inputValidator((d) => LatestHealthSchema.parse(d))
  .handler(async ({ data }) =>
    getLatestHealthObservation(data.accessToken, data.metricKey as HealthMetricKey),
  );

