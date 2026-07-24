import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { bulkLogHealthObservations } from "./bulkLogObservations.server";
import { BULK_MAX_DAYS } from "@/lib/timeline/bulkObservations";

const Schema = z.object({
  accessToken: z.string().min(1),
  metricKey: z.string().trim().min(1).max(80),
  dates: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .min(1)
    .max(BULK_MAX_DAYS),
  valueNumeric: z.number().finite().nullable().optional(),
  valueText: z.string().trim().max(200).nullable().optional(),
  unit: z.string().trim().max(20).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  observedAtHour: z.number().int().min(0).max(23).optional(),
  observedAtMinute: z.number().int().min(0).max(59).optional(),
});

export const bulkLogHealthObservationsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Schema.parse(d))
  .handler(async ({ data }) =>
    bulkLogHealthObservations(data.accessToken, {
      metricKey: data.metricKey,
      dates: data.dates,
      valueNumeric: data.valueNumeric ?? null,
      valueText: data.valueText ?? null,
      unit: data.unit ?? null,
      notes: data.notes ?? null,
      observedAtHour: data.observedAtHour,
      observedAtMinute: data.observedAtMinute,
    }),
  );
