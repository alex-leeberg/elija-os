/**
 * autolog.functions — the day asks, the family answers.
 *
 * Three calls only: which tiles to offer, save an answer, take an answer back.
 * Everything else (which question, when to pulse) is pure logic in
 * `@elija-os/core/autolog/prompt`.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { AutoLogKind } from "@elija-os/core/autolog/prompt";

import type { AutoLogOption, DayLogSource, SaveAutoLogResult } from "./dayLogWrite.server";

const KIND = z.enum(["food", "weight", "medication", "sleep", "bowel", "note"]);
const DAY_KEY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const OptionsSchema = z.object({
  accessToken: z.string().min(1),
  kind: KIND,
  full: z.boolean().optional(),
});

export const listAutoLogOptionsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => OptionsSchema.parse(data))
  .handler(async ({ data }): Promise<{ options: AutoLogOption[] }> => {
    const { loadAutoLogOptions } = await import("./dayLogWrite.server");
    return { options: await loadAutoLogOptions(data.accessToken, data.kind as AutoLogKind, { full: data.full }) };
  });

const SaveSchema = z.object({
  accessToken: z.string().min(1),
  kind: KIND,
  dayKey: DAY_KEY.optional(),
  plannedDayItemId: z.string().uuid().nullish(),
  optionKey: z.string().min(1).max(120).nullish(),
  valueNumeric: z.number().finite().nullish(),
  valueText: z.string().max(2000).nullish(),
  fromChild: z.boolean().optional(),
  desired: z.enum(["on", "off"]).nullish(),
  entryId: z.string().uuid().nullish(),
  /** Chat message this answer was logged from; its metadata remembers the entry. */
  messageId: z.string().uuid().nullish(),
});

export const saveAutoLogAnswerFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SaveSchema.parse(data))
  .handler(async ({ data }): Promise<SaveAutoLogResult> => {
    const { getVerifiedAdminFamily } = await import("./plannerSync.server");
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { resolveFamilyLiveDay } = await import("./dayRollover.server");
    const live = await resolveFamilyLiveDay(admin.familyId);
    const dayKey = data.dayKey ?? live.dayKey;

    const { saveAutoLogAnswer } = await import("./dayLogWrite.server");
    try {
      const result = await saveAutoLogAnswer(data.accessToken, {
        kind: data.kind as AutoLogKind,
        dayKey,
        plannedDayItemId: data.plannedDayItemId ?? null,
        optionKey: data.optionKey ?? null,
        valueNumeric: data.valueNumeric ?? null,
        valueText: data.valueText ?? null,
        fromChild: data.fromChild ?? false,
        desired: data.desired ?? null,
        entryId: data.entryId ?? null,
        pulledForwardAt: dayKey === live.dayKey ? live.pulledForwardAt : null,
      });
      if (data.messageId) {
        const { linkMessageLoggedEntry } = await import("./dayLogWrite.server");
        await linkMessageLoggedEntry(admin.familyId, data.messageId, result.state === "on" ? result.entryId : null);
      }
      return result;
    } catch (error) {
      /* A refused answer used to vanish without a trace — that is exactly why a
         real device failure could not be explained afterwards. Every refusal now
         leaves its reason in the family's own event log, and the reason travels
         to the screen so the family sees "sign in again" or "try again". */
      const reason = error instanceof Error ? error.message : "unknown";
      const { recordFamilyEvent } = await import("./familyEvents.server");
      await recordFamilyEvent({
        familyId: admin.familyId,
        eventType: "autolog_write_failed",
        source: data.fromChild ? "kid" : "admin",
        severity: "notable",
        createdBy: admin.userId,
        payload: {
          summary: `${data.kind} refused for ${dayKey}: ${reason}`,
          kind: data.kind,
          dayKey,
          plannedDayItemId: data.plannedDayItemId ?? null,
          optionKey: data.optionKey ?? null,
          reason,
        },
      }).catch(() => undefined);
      throw new Error(`autolog-write-failed:${reason}`);
    }
  });

const AnswersSchema = z.object({
  accessToken: z.string().min(1),
  kind: KIND,
  dayKey: DAY_KEY.optional(),
  plannedDayItemId: z.string().uuid().nullish(),
});

/** What this card already holds today, so the drawer never opens blank and a tap never deletes by surprise. */
export const listAutoLogAnswersFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AnswersSchema.parse(data))
  .handler(async ({ data }): Promise<{ keys: string[] }> => {
    const { getVerifiedAdminFamily } = await import("./plannerSync.server");
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { resolveFamilyLiveDayKey } = await import("./dayRollover.server");
    const dayKey = data.dayKey ?? (await resolveFamilyLiveDayKey(admin.familyId));
    const { loadAutoLogAnswers } = await import("./dayLogWrite.server");
    return {
      keys: await loadAutoLogAnswers(data.accessToken, {
        kind: data.kind as AutoLogKind,
        dayKey,
        plannedDayItemId: data.plannedDayItemId ?? null,
      }),
    };
  });

const RemoveSchema = z.object({
  accessToken: z.string().min(1),
  source: z.enum([
    "nutrition_log_entries",
    "health_observations",
    "daily_metric_entries",
    "daily_logbook_entries",
  ]),
  entryId: z.string().uuid(),
});

export const removeDayLogEntryFn = createServerFn({ method: "POST" })
  .inputValidator((data) => RemoveSchema.parse(data))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const { removeDayLogEntry } = await import("./dayLogWrite.server");
    return removeDayLogEntry(data.accessToken, {
      source: data.source as DayLogSource,
      entryId: data.entryId,
    });
  });

const UpdateSchema = z.object({
  accessToken: z.string().min(1),
  source: z.enum([
    "nutrition_log_entries",
    "health_observations",
    "daily_metric_entries",
    "daily_logbook_entries",
  ]),
  entryId: z.string().uuid(),
  valueNumeric: z.number().finite().nullable().optional(),
  valueText: z.string().max(2000).nullable().optional(),
  unit: z.enum(["Stück", "Packung", "g", "Glas", "ml"]).nullable().optional(),
  rememberUnit: z.boolean().optional(),
  servingSize: z
    .object({
      gramsPerPack: z.number().positive().max(10000).nullable().optional(),
      mlPerServing: z.number().positive().max(3000).nullable().optional(),
    })
    .optional(),
});

export const updateDayLogEntryFn = createServerFn({ method: "POST" })
  .inputValidator((data) => UpdateSchema.parse(data))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const { updateDayLogEntry } = await import("./dayLogWrite.server");
    return updateDayLogEntry(data.accessToken, {
      source: data.source as DayLogSource,
      entryId: data.entryId,
      ...(data.valueNumeric !== undefined ? { valueNumeric: data.valueNumeric } : {}),
      ...(data.valueText !== undefined ? { valueText: data.valueText } : {}),
      ...(data.unit !== undefined ? { unit: data.unit } : {}),
      ...(data.rememberUnit !== undefined ? { rememberUnit: data.rememberUnit } : {}),
      ...(data.servingSize !== undefined ? { servingSize: data.servingSize } : {}),
    });
  });

const ResolveSchema = z.object({
  accessToken: z.string().min(1),
  plannedDayItemId: z.string().uuid(),
});

export const resolveAutoLogForItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ResolveSchema.parse(data))
  .handler(async ({
    data,
  }): Promise<{
    kind: AutoLogKind | null;
    label: string | null;
    voiceDefault: boolean;
    idleCloseSeconds: number;
  }> => {
    const { resolveAutoLogForItem } = await import("./dayLogWrite.server");
    return resolveAutoLogForItem(data.accessToken, data.plannedDayItemId);
  });
