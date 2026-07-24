import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  aiFillGaps,
  applyTemplateHardOverwrite,
  clearPlannedDay,
  ensureBackboneBeforeAi,
  setPlannedDayClearedAt,
} from "./dayPlanCore.server";
import { assertWalletHasFishOrHibernate } from "./hibernationResponse.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const PlanDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const HHMMSchema = z.string().regex(/^\d{2}:\d{2}$/).optional();

export const applyTemplateHardOverwriteFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        accessToken: z.string().min(1),
        planDate: PlanDateSchema,
        templateId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data }) =>
    applyTemplateHardOverwrite(data.accessToken, data.planDate, data.templateId),
  );

export const aiFillGapsFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        accessToken: z.string().min(1),
        planDate: PlanDateSchema,
        fromTime: HHMMSchema,
        toTime: HHMMSchema,
        manualContext: z.string().max(2000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    // Gate the AI call on wallet balance BEFORE burning fish. On empty
    // wallet this throws a 402 hibernation Response the client parses
    // via `useHibernationGuard` into a Winterschlaf notice — not an
    // error toast.
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await assertWalletHasFishOrHibernate(admin.familyId);
    return aiFillGaps(data.accessToken, data.planDate, {
      fromTime: data.fromTime,
      toTime: data.toTime,
      manualContext: data.manualContext,
    });
  });

export const ensureBackboneBeforeAiFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        accessToken: z.string().min(1),
        planDate: PlanDateSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => ensureBackboneBeforeAi(data.accessToken, data.planDate));

export const clearPlannedDayFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        accessToken: z.string().min(1),
        planDate: PlanDateSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => clearPlannedDay(data.accessToken, data.planDate));

export const setPlannedDayClearedAtFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        accessToken: z.string().min(1),
        planDate: PlanDateSchema,
        clearedAt: z.string().datetime().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data }) =>
    setPlannedDayClearedAt(data.accessToken, data.planDate, data.clearedAt),
  );
