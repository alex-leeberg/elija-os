import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  createCustomMetric,
  listFilterableMetrics,
  type CustomMetricCategory,
} from "./customMetrics.server";

const ListSchema = z.object({ accessToken: z.string().min(1) });

export const listFilterableMetricsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => ListSchema.parse(d))
  .handler(async ({ data }) => listFilterableMetrics(data.accessToken));

export const CreateCustomMetricSchema = z.object({
  accessToken: z.string().min(1),
  label: z.string().trim().min(1).max(60),
  category: z.enum(["vital", "bodily", "growth", "custom"]),
  unit: z
    .string()
    .trim()
    .max(20)
    .regex(/^[a-zA-Z0-9°%/_\- .]*$/u, "invalid-unit")
    .nullable()
    .optional(),
  iconName: z.string().trim().max(60).nullable().optional(),
});

export const createCustomMetricFn = createServerFn({ method: "POST" })
  .inputValidator((d) => CreateCustomMetricSchema.parse(d))
  .handler(async ({ data }) =>
    createCustomMetric(data.accessToken, {
      label: data.label,
      category: data.category as CustomMetricCategory,
      unit: data.unit ?? null,
      iconName: data.iconName ?? null,
    }),
  );
