import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  getDailyLogbookState,
  getNutritionLoggerState,
  saveDailyLogbookEntry,
  saveNutritionLog,
} from "./adminDaily.server";

const AccessTokenSchema = z.object({
  accessToken: z.string().min(1),
});

const LogbookStateSchema = AccessTokenSchema.extend({
  entryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const SaveLogbookSchema = AccessTokenSchema.extend({
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sleepRating: z.number().int().min(1).max(5),
  moodRating: z.number().int().min(1).max(5),
  notes: z.string().trim().max(2000),
});

const NutritionStateSchema = AccessTokenSchema.extend({
  logDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const SaveNutritionSchema = AccessTokenSchema.extend({
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tagKeys: z.array(z.string().min(1).max(80)).max(80),
});

export const getAdminDailyLogbook = createServerFn({ method: "POST" })
  .inputValidator((data) => LogbookStateSchema.parse(data))
  .handler(async ({ data }) => getDailyLogbookState(data.accessToken, data.entryDate));

export const saveAdminDailyLogbook = createServerFn({ method: "POST" })
  .inputValidator((data) => SaveLogbookSchema.parse(data))
  .handler(async ({ data }) => saveDailyLogbookEntry(data.accessToken, data));

export const getAdminNutritionLogger = createServerFn({ method: "POST" })
  .inputValidator((data) => NutritionStateSchema.parse(data))
  .handler(async ({ data }) => getNutritionLoggerState(data.accessToken, data.logDate));

export const saveAdminNutritionLogger = createServerFn({ method: "POST" })
  .inputValidator((data) => SaveNutritionSchema.parse(data))
  .handler(async ({ data }) => saveNutritionLog(data.accessToken, data));
