import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getVerifiedAdminFamily } from "./plannerSync.server";

const Token = z.object({ accessToken: z.string().min(1) });
const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Brain Board card + drawer: what the bear learned and how the week is covered. */
export const getTemplateLearningStateFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { getTemplateLearningState, runTemplateLearningIfDue } =
      await import("./templateLearning.server");
    await runTemplateLearningIfDue(admin.familyId).catch(() => null);
    return getTemplateLearningState(admin.familyId);
  });

export const setTemplateLearningEnabledFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ enabled: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { getTemplateLearningState, setTemplateLearningEnabled } =
      await import("./templateLearning.server");
    await setTemplateLearningEnabled(admin.familyId, data.enabled);
    return getTemplateLearningState(admin.familyId);
  });

/** "Remember this day as a template" — also as a second variant. */
export const learnTemplateFromDayFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ planDate: IsoDate }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { getTemplateLearningState, learnTemplateFromDay } =
      await import("./templateLearning.server");
    const created = await learnTemplateFromDay(admin.familyId, admin.userId, data.planDate);
    return { created, state: await getTemplateLearningState(admin.familyId) };
  });

/** The bear's note on a prepared day (null when there is nothing to say). */
export const getDayTemplatePickFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ planDate: IsoDate }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { getDayTemplatePick } = await import("./templateLearning.server");
    return getDayTemplatePick(admin.familyId, data.planDate);
  });

export const acknowledgeDayTemplatePickFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ planDate: IsoDate }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { acknowledgeDayTemplatePick } = await import("./templateLearning.server");
    return acknowledgeDayTemplatePick(admin.familyId, data.planDate);
  });

/** Plan hub: tomorrow, the day after and the next days at a glance. */
export const getPlanHorizonFn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    Token.extend({ days: z.number().int().min(2).max(14).default(6) }).parse(input),
  )
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { getPlanHorizon } = await import("./planHorizon.server");
    return getPlanHorizon(admin.familyId, data.days);
  });
