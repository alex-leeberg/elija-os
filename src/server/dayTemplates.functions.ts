import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  buildTodayPlan,
  deleteDayTemplate,
  duplicateDayTemplate,
  extractDayTemplate,
  listDayTemplates,
  listFamilyConceptsForPicker,
  upsertDayTemplate,
} from "./dayTemplates.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const Access = z.object({ accessToken: z.string().min(1) });

const BlockSchema = z.object({
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  title: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(600).nullable().optional(),
  activityConceptId: z.string().uuid().nullable().optional(),
  blockKind: z
    .enum(["routine", "meal", "transition", "therapy", "school", "free", "sleep", "other"])
    .optional(),
});

const Upsert = Access.extend({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(1000).nullable().optional(),
  defaultWeekdays: z.string().trim().max(40).optional(),
  isActive: z.boolean().optional(),
  blocks: z.array(BlockSchema).max(40),
});

const DeleteSchema = Access.extend({ id: z.string().uuid() });

export const listDayTemplatesFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return listDayTemplates(admin.familyId);
  });

export const upsertDayTemplateFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Upsert.parse(d))
  .handler(async ({ data }) => upsertDayTemplate(data.accessToken, data));

export const deleteDayTemplateFn = createServerFn({ method: "POST" })
  .inputValidator((d) => DeleteSchema.parse(d))
  .handler(async ({ data }) => deleteDayTemplate(data.accessToken, data.id));

export const duplicateDayTemplateFn = createServerFn({ method: "POST" })
  .inputValidator((d) => DeleteSchema.parse(d))
  .handler(async ({ data }) => duplicateDayTemplate(data.accessToken, data.id));

export const previewTodayFusedPlanFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const plan = await buildTodayPlan(admin.familyId, new Date());
    return {
      templateName: plan.template?.name ?? null,
      items: plan.items.map((i) => ({
        source: i.source,
        start: i.start,
        end: i.end,
        title: i.title,
        blockKind: i.blockKind ?? null,
        location: i.location ?? null,
      })),
    };
  });

const ExtractSchema = Access.extend({
  rawText: z.string().trim().min(1).max(8000),
});

export const extractDayTemplateFn = createServerFn({ method: "POST" })
  .inputValidator((d) => ExtractSchema.parse(d))
  .handler(async ({ data }) => extractDayTemplate(data.accessToken, data.rawText));

export const listFamilyConceptsForPickerFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return listFamilyConceptsForPicker(admin.familyId);
  });
