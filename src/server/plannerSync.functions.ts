import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  addPlannedItem,
  completeDevicePlannerItem,
  completePlannedItem,
  completeRoutineParent,
  convertItemToRoutine,
  generateAdminPlannerDraft,
  getAdminPlannerCloudState,
  getDevicePlannerSnapshot,
  getPlannedDay,
  getPlannedDayRange,
  getVerifiedAdminFamily,
  movePlannedItem,
  injectCalendarEvent,
  patchPlannedItem,
  removePlannedItem,
  reorderPlannedDay,
  replaceAdminPlannerQueue,
  replaceAdminRoutineTemplates,
  setPlannedDayLock,
  startDeviceSessionWithPin,
  togglePlannedItemLock,
  undoCompletePlannedItem,
  upsertSingleAdminTemplate,
} from "./plannerSync.server";
import { fetchUpcomingCalendarEvents } from "./googleCalendar.server";

const DaySegmentSchema = z.enum(["morning", "late_morning", "noon", "afternoon", "evening"]);
const TimeAnchorSchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/)
  .optional();

const DeviceSessionSchema = z.object({
  pin: z.string().min(4).max(12),
});

const DeviceTokenSchema = z.object({
  deviceToken: z.string().optional(),
});

const CompletionSchema = z.object({
  deviceToken: z.string().optional(),
  mutationId: z.string().min(1),
  eventType: z.enum([
    "activity_started",
    "activity_completed",
    "timer_rejected_drag",
    "panic_override",
  ]),
  plannerItemId: z.string().optional(),
  plannedDayItemId: z.string().optional(),
  localQueueItemId: z.string().min(1),
  conceptId: z.string().min(1),
  label: z.string().min(1),
  position: z.number().int().min(0),
  occurredAt: z.string().min(1),
  location: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      accuracy: z.number().optional(),
    })
    .optional(),
});

const PlannerQueueItemSchema = z.object({
  id: z.string().min(1),
  conceptId: z.string().min(1),
  label: z.string().min(1),
  symbol: z.string().min(1),
  status: z.enum(["active", "next", "later", "completed"]),
  position: z.number().int().min(0),
  daySegment: DaySegmentSchema.optional(),
  startTime: TimeAnchorSchema,
  endTime: TimeAnchorSchema,
  minDurationSeconds: z.number().int().min(0).optional(),
  updatedAt: z.string().min(1),
});

const RoutineTemplateSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  updatedAt: z.string().min(1),
  items: z.array(
    z.object({
      conceptId: z.string().min(1),
      label: z.string().min(1),
      symbol: z.string().min(1),
      daySegment: DaySegmentSchema.optional(),
      startTime: TimeAnchorSchema,
      endTime: TimeAnchorSchema,
      minDurationSeconds: z.number().int().min(0).optional(),
    }),
  ),
});

const AdminAccessTokenSchema = z.object({ accessToken: z.string().min(1) });

const AdminQueueSchema = z.object({
  accessToken: z.string().min(1),
  queue: z.array(PlannerQueueItemSchema),
});

const AdminTemplatesSchema = z.object({
  accessToken: z.string().min(1),
  templates: z.array(RoutineTemplateSchema),
});

const PlannerDraftSchema = z.object({
  accessToken: z.string().min(1),
  manualContext: z.string().trim().max(2000),
  transitionGranularity: z.enum(["low", "medium", "high"]),
  scheduledFor: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  currentQueue: z
    .array(
      z.object({
        label: z.string(),
        daySegment: z.string().optional(),
        startTime: z.string().optional(),
        status: z.string().optional(),
      }),
    )
    .max(80)
    .optional(),
  source: z.enum(["manual", "ai", "cron"]).optional(),
  preserveCompleted: z.boolean().optional(),
});

const GetPlannedDaySchema = z.object({
  accessToken: z.string().min(1),
  planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const PlannedDayRangeSchema = z.object({
  accessToken: z.string().min(1),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const SetPlannedDayLockSchema = z.object({
  accessToken: z.string().min(1),
  planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isLocked: z.boolean(),
});

const InjectCalendarEventSchema = z.object({
  accessToken: z.string().min(1),
  planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable(),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable(),
  title: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(600).nullable(),
  daySegment: z.enum(["morning", "late_morning", "noon", "afternoon", "evening"]),
  energyImpact: z.enum(["charge", "drain", "neutral"]).nullable(),
  cognitiveLoad: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
  requiresTransitionSupport: z.boolean(),
  hyperfocusRisk: z.boolean(),
  saveAsConcept: z.boolean(),
  locationId: z.string().uuid().nullable(),
});

const ListCalendarEventsSchema = z.object({
  accessToken: z.string().min(1),
  days: z.number().int().min(1).max(14).optional(),
});

export const getPlannedDayFn = createServerFn({ method: "POST" })
  .inputValidator((data) => GetPlannedDaySchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return getPlannedDay(admin.familyId, data.planDate);
  });

export const getPlannedDayRangeFn = createServerFn({ method: "POST" })
  .inputValidator((data) => PlannedDayRangeSchema.parse(data))
  .handler(async ({ data }) => getPlannedDayRange(data.accessToken, data.fromDate, data.toDate));

export const setPlannedDayLockFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SetPlannedDayLockSchema.parse(data))
  .handler(async ({ data }) => setPlannedDayLock(data.accessToken, data.planDate, data.isLocked));

export const injectCalendarEventFn = createServerFn({ method: "POST" })
  .inputValidator((data) => InjectCalendarEventSchema.parse(data))
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return injectCalendarEvent(accessToken, rest);
  });

export const listCalendarEventsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ListCalendarEventsSchema.parse(data))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return fetchUpcomingCalendarEvents(admin.familyId, { days: data.days ?? 3 });
  });

export const startElijaCloudDeviceSession = createServerFn({ method: "POST" })
  .inputValidator((data) => DeviceSessionSchema.parse(data))
  .handler(async ({ data }) => startDeviceSessionWithPin(data.pin));

export const getElijaDevicePlannerSnapshot = createServerFn({ method: "POST" })
  .inputValidator((data) => DeviceTokenSchema.parse(data))
  .handler(async ({ data }) => getDevicePlannerSnapshot(data.deviceToken));

export const replayElijaCompletionMutation = createServerFn({ method: "POST" })
  .inputValidator((data) => CompletionSchema.parse(data))
  .handler(async ({ data }) => completeDevicePlannerItem(data));

export const getAdminPlannerSyncState = createServerFn({ method: "POST" })
  .inputValidator((data) => AdminAccessTokenSchema.parse(data))
  .handler(async ({ data }) => getAdminPlannerCloudState(data.accessToken));

export const saveAdminPlannerQueue = createServerFn({ method: "POST" })
  .inputValidator((data) => AdminQueueSchema.parse(data))
  .handler(async ({ data }) => replaceAdminPlannerQueue(data.accessToken, data.queue));

export const saveAdminRoutineTemplates = createServerFn({ method: "POST" })
  .inputValidator((data) => AdminTemplatesSchema.parse(data))
  .handler(async ({ data }) => replaceAdminRoutineTemplates(data.accessToken, data.templates));

const AdminSingleTemplateSchema = z.object({
  accessToken: z.string().min(1),
  template: RoutineTemplateSchema,
});

export const saveSingleAdminTemplate = createServerFn({ method: "POST" })
  .inputValidator((data) => AdminSingleTemplateSchema.parse(data))
  .handler(async ({ data }) => upsertSingleAdminTemplate(data.accessToken, data.template));

export const generateAdminPlannerDraftFn = createServerFn({ method: "POST" })
  .inputValidator((data) => PlannerDraftSchema.parse(data))
  .handler(async ({ data }) => generateAdminPlannerDraft(data.accessToken, data));

const RegeneratePlannedDaySchema = z.object({
  accessToken: z.string().min(1),
  planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  manualContext: z.string().trim().max(2000).optional(),
  transitionGranularity: z.enum(["low", "medium", "high"]).optional(),
  preserveCompleted: z.boolean().optional(),
});

export const regeneratePlannedDayFn = createServerFn({ method: "POST" })
  .inputValidator((data) => RegeneratePlannedDaySchema.parse(data))
  .handler(async ({ data }) =>
    generateAdminPlannerDraft(data.accessToken, {
      manualContext: data.manualContext ?? "",
      transitionGranularity: data.transitionGranularity ?? "medium",
      scheduledFor: data.planDate,
      preserveCompleted: data.preserveCompleted ?? true,
      source: "manual",
    }),
  );

/* Phase 7 — planned_day_items mutation server fns */

const PlanDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const PatchPlannedItemSchema = z.object({
  accessToken: z.string().min(1),
  plannedDayItemId: z.string().uuid(),
  daySegment: DaySegmentSchema.optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  minDurationSeconds: z.number().int().min(0).optional(),
  label: z.string().trim().min(1).max(120).optional(),
  symbol: z.string().trim().min(1).max(8).optional(),
  estimatedDurationMinutes: z.number().int().min(0).max(24 * 60).nullable().optional(),
  startTimeIsFixed: z.boolean().optional(),
  isRoutine: z.boolean().optional(),
  routineColor: z.enum(["blue", "pink", "mint", "peach", "lavender"]).nullable().optional(),
  parentItemId: z.string().uuid().nullable().optional(),
});

export const patchPlannedItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => PatchPlannedItemSchema.parse(data))
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return patchPlannedItem(accessToken, rest);
  });

const RegeneratePlannedDayGapSchema = z.object({
  accessToken: z.string().min(1),
  planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fromTime: z.string().regex(/^\d{2}:\d{2}$/),
  toTime: z.string().regex(/^\d{2}:\d{2}$/),
  manualContext: z.string().trim().max(2000).optional(),
});

export const regeneratePlannedDayGapFn = createServerFn({ method: "POST" })
  .inputValidator((data) => RegeneratePlannedDayGapSchema.parse(data))
  .handler(async ({ data }) => {
    const gapMin = (() => {
      const [fh, fm] = data.fromTime.split(":").map(Number);
      const [th, tm] = data.toTime.split(":").map(Number);
      return Math.max(0, th * 60 + tm - (fh * 60 + fm));
    })();
    const intent = (data.manualContext ?? "").trim();
    const ctx = [
      `Es gibt eine freie Lücke von ${data.fromTime} bis ${data.toTime} (${gapMin} Minuten).`,
      "Fülle AUSSCHLIESSLICH diese Lücke mit passenden Aktivitäten.",
      "Bewege oder lösche KEINE bestehenden Items. Bestehende fixe Anker müssen unverändert bleiben.",
      intent ? `Zusätzlicher Kontext: ${intent}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    return generateAdminPlannerDraft(data.accessToken, {
      manualContext: ctx,
      transitionGranularity: "medium",
      scheduledFor: data.planDate,
      preserveCompleted: true,
      source: "manual",
    });
  });

const ReorderPlannedDaySchema = z.object({
  accessToken: z.string().min(1),
  planDate: PlanDateSchema,
  orderedItemIds: z.array(z.string().uuid()),
});

export const reorderPlannedDayFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ReorderPlannedDaySchema.parse(data))
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return reorderPlannedDay(accessToken, rest);
  });

const MovePlannedItemSchema = z.object({
  accessToken: z.string().min(1),
  planDate: PlanDateSchema,
  itemId: z.string().uuid(),
  beforeItemId: z.string().uuid().nullable(),
  afterItemId: z.string().uuid().nullable().optional(),
});

export const movePlannedItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => MovePlannedItemSchema.parse(data))
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return movePlannedItem(accessToken, rest);
  });

const AddPlannedItemSchema = z.object({
  accessToken: z.string().min(1),
  planDate: PlanDateSchema,
  conceptKey: z.string().min(1),
  label: z.string().min(1),
  symbol: z.string().optional(),
  daySegment: DaySegmentSchema.optional(),
  minDurationSeconds: z.number().int().min(0).optional(),
  estimatedDurationMinutes: z.number().int().min(0).max(24 * 60).nullable().optional(),
  insertAt: z.number().int().min(0).optional(),
  beforeItemId: z.string().uuid().nullable().optional(),
  parentItemId: z.string().uuid().nullable().optional(),
});

export const addPlannedItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AddPlannedItemSchema.parse(data))
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return addPlannedItem(accessToken, rest);
  });

const ConvertToRoutineSchema = z.object({
  accessToken: z.string().min(1),
  plannedDayItemId: z.string().uuid(),
  routineColor: z.enum(["blue", "pink", "mint", "peach", "lavender"]).nullable().optional(),
  childItemIds: z.array(z.string().uuid()).optional(),
});

export const convertItemToRoutineFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ConvertToRoutineSchema.parse(data))
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return convertItemToRoutine(accessToken, rest);
  });

const RemovePlannedItemSchema = z.object({
  accessToken: z.string().min(1),
  plannedDayItemId: z.string().uuid(),
});

export const removePlannedItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => RemovePlannedItemSchema.parse(data))
  .handler(async ({ data }) => removePlannedItem(data.accessToken, data.plannedDayItemId));

const TogglePlannedItemLockSchema = z.object({
  accessToken: z.string().min(1),
  plannedDayItemId: z.string().uuid(),
  isLocked: z.boolean(),
});

export const togglePlannedItemLockFn = createServerFn({ method: "POST" })
  .inputValidator((data) => TogglePlannedItemLockSchema.parse(data))
  .handler(async ({ data }) =>
    togglePlannedItemLock(data.accessToken, data.plannedDayItemId, data.isLocked),
  );

const PlannedItemIdSchema = z.object({
  accessToken: z.string().min(1),
  plannedDayItemId: z.string().uuid(),
  idempotencyKey: z.string().min(8).max(120).optional(),
});

export const completePlannedItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => PlannedItemIdSchema.parse(data))
  .handler(async ({ data }) => completePlannedItem(data.accessToken, data.plannedDayItemId, data.idempotencyKey));

export const undoCompletePlannedItemFn = createServerFn({ method: "POST" })
  .inputValidator((data) => PlannedItemIdSchema.parse(data))
  .handler(async ({ data }) => undoCompletePlannedItem(data.accessToken, data.plannedDayItemId));

export const completeRoutineParentFn = createServerFn({ method: "POST" })
  .inputValidator((data) => PlannedItemIdSchema.parse(data))
  .handler(async ({ data }) => completeRoutineParent(data.accessToken, data.plannedDayItemId));

/* Phase 4 — Day template (unified) wrappers */
import {
  addDayTemplateItem,
  createDayTemplateV2,
  deleteDayTemplateV2,
  duplicateDayTemplateV2,
  getDayTemplateItems,
  listDayTemplatesV2,
  listDayTemplatesWithItems,
  pushTemplateToFutureDays,
  reorderDayTemplate,
  setPlannedDayType,
  updateDayTemplateMeta,
} from "./plannerSync.server";

const TemplateIdSchema = z.object({
  accessToken: z.string().min(1),
  templateId: z.string().uuid(),
});

const DayTypeSchema = z.enum([
  "standard",
  "holiday_home",
  "holiday_trip",
  "holiday_transit",
]);

export const listDayTemplatesV2Fn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ accessToken: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => listDayTemplatesV2(data.accessToken));

export const listDayTemplatesWithItemsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ accessToken: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => listDayTemplatesWithItems(data.accessToken));

export const createDayTemplateV2Fn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ accessToken: z.string().min(1), name: z.string().trim().min(1).max(80) }).parse(d),
  )
  .handler(async ({ data }) => createDayTemplateV2(data.accessToken, { name: data.name }));

export const deleteDayTemplateV2Fn = createServerFn({ method: "POST" })
  .inputValidator((d) => TemplateIdSchema.parse(d))
  .handler(async ({ data }) => deleteDayTemplateV2(data.accessToken, data.templateId));

export const duplicateDayTemplateV2Fn = createServerFn({ method: "POST" })
  .inputValidator((d) => TemplateIdSchema.parse(d))
  .handler(async ({ data }) =>
    duplicateDayTemplateV2(data.accessToken, { templateId: data.templateId }),
  );

export const pushTemplateToFutureDaysFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        templateId: z.string().uuid(),
        fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) =>
    pushTemplateToFutureDays(data.accessToken, {
      templateId: data.templateId,
      fromDate: data.fromDate,
    }),
  );

export const setPlannedDayTypeFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        dayType: DayTypeSchema,
      })
      .parse(d),
  )
  .handler(async ({ data }) =>
    setPlannedDayType(data.accessToken, { planDate: data.planDate, dayType: data.dayType }),
  );

export const updateDayTemplateMetaFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        templateId: z.string().uuid(),
        name: z.string().trim().min(1).max(80).optional(),
        defaultWeekdays: z.string().trim().max(40).optional(),
        appliesOnVacation: z.boolean().optional(),
        dayType: DayTypeSchema.optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return updateDayTemplateMeta(accessToken, rest);
  });

export const getDayTemplateItemsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => TemplateIdSchema.parse(d))
  .handler(async ({ data }) => getDayTemplateItems(data.accessToken, data.templateId));

export const addDayTemplateItemFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        templateId: z.string().uuid(),
        conceptKey: z.string().min(1),
        label: z.string().min(1),
        symbol: z.string().optional(),
        daySegment: DaySegmentSchema.optional(),
        minDurationSeconds: z.number().int().min(0).optional(),
        estimatedDurationMinutes: z.number().int().min(0).max(24 * 60).nullable().optional(),
        insertAt: z.number().int().min(0).optional(),
        parentItemId: z.string().uuid().nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return addDayTemplateItem(accessToken, rest);
  });

export const reorderDayTemplateFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        templateId: z.string().uuid(),
        orderedItemIds: z.array(z.string().uuid()),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return reorderDayTemplate(accessToken, rest);
  });

/* Phase 4 follow-up — Saved Routines (toolbox) */
import {
  deleteSavedRoutine,
  instantiateSavedRoutine,
  listSavedRoutines,
  saveItemAsRoutine,
  updateSavedRoutine,
  replaceSavedRoutineSteps,
  previewSavedRoutineReach,
  propagateSavedRoutine,
  syncRoutineFromDayItem,
} from "./plannerSync.server";

export const listSavedRoutinesFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        includeArchived: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) =>
    listSavedRoutines(data.accessToken, { includeArchived: data.includeArchived }),
  );

export const saveItemAsRoutineFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        plannedDayItemId: z.string().uuid(),
        name: z.string().trim().min(1).max(80).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return saveItemAsRoutine(accessToken, rest);
  });

export const deleteSavedRoutineFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({ accessToken: z.string().min(1), savedRoutineId: z.string().uuid() })
      .parse(d),
  )
  .handler(async ({ data }) => deleteSavedRoutine(data.accessToken, data.savedRoutineId));

export const updateSavedRoutineFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        savedRoutineId: z.string().uuid(),
        name: z.string().trim().min(1).max(80).optional(),
        symbol: z.string().min(1).max(8).optional(),
        routineColor: z.enum(["blue", "pink", "mint", "peach", "lavender"]).optional(),
        isArchived: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return updateSavedRoutine(accessToken, rest);
  });

export const instantiateSavedRoutineFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        savedRoutineId: z.string().uuid(),
        target: z.discriminatedUnion("kind", [
          z.object({
            kind: z.literal("plan"),
            planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            insertAt: z.number().int().min(0).optional(),
            beforeItemId: z.string().uuid().nullable().optional(),
          }),
          z.object({
            kind: z.literal("template"),
            templateId: z.string().uuid(),
            insertAt: z.number().int().min(0).optional(),
          }),
        ]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return instantiateSavedRoutine(accessToken, rest);
  });

const RoutineStepSchema = z.object({
  conceptKey: z.string().min(1).max(120),
  label: z.string().min(1).max(200),
  symbol: z.string().max(64),
  minDurationSeconds: z.number().int().min(0).max(86400),
  estimatedDurationMinutes: z.number().int().min(0).max(1440).nullable(),
});

export const replaceSavedRoutineStepsFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        savedRoutineId: z.string().uuid(),
        steps: z.array(RoutineStepSchema).max(40),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return replaceSavedRoutineSteps(accessToken, rest);
  });

export const previewSavedRoutineReachFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ accessToken: z.string().min(1), savedRoutineId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data }) => previewSavedRoutineReach(data.accessToken, data.savedRoutineId));

export const propagateSavedRoutineFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1),
        savedRoutineId: z.string().uuid(),
        targets: z.object({ templates: z.boolean(), futureDays: z.boolean(), today: z.boolean() }),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { accessToken, ...rest } = data;
    return propagateSavedRoutine(accessToken, rest);
  });

export const syncRoutineFromDayItemFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ accessToken: z.string().min(1), plannedDayItemId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data }) => syncRoutineFromDayItem(data.accessToken, { plannedDayItemId: data.plannedDayItemId }));
