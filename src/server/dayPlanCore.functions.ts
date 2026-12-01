import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  aiFillGaps,
  applyTemplateHardOverwrite,
  clearPlannedDay,
  ensureBackboneBeforeAi,
  setPlannedDayClearedAt,
} from "./dayPlanCore.server";
import { assertFishForAction } from "./aiBudget.server";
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
    // Priced gate: the price comes from the single pricing table, so the
    // gate can never drift from what the UI advertises. Free actions
    // (0 🐟) intentionally bypass the wallet; a priced one throws the 402
    // hibernation Response the client parses via `useHibernationGuard`.
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await assertFishForAction(admin.familyId, "planning_autofill");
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
        // "purge" is the curation intent: veto tombstones and the day's kid
        // messages go too, so an emptied day is really empty.
        mode: z.enum(["protect-past", "purge"]).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => clearPlannedDay(data.accessToken, data.planDate, data.mode));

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
