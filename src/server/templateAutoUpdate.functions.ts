import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import {
  acceptTemplateAutoUpdateProposal,
  acknowledgeTemplateAutoUpdates,
  acknowledgeDayAutoUpdateInPlan,
  getDayAutoUpdateMark,
  getDayAutoUpdateStatus,
  dismissTemplateAutoUpdateProposal,
  setTemplateAutoUpdateApproval,
  getTemplateAutoUpdateState,
  restoreTemplateSnapshot,
  revertTemplateAutoUpdate,
  runTemplateAutoUpdateIfDue,
  setTemplateAutoUpdateMode,
} from "./templateAutoUpdate.server";

const Token = z.object({ accessToken: z.string().min(1) });

/** Runs today's check once (cheap no-op afterwards) and returns the log. */
export const getTemplateAutoUpdatesFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    // Learning first: a template learned today is refined from tomorrow on.
    const { runTemplateLearningIfDue } = await import("./templateLearning.server");
    await runTemplateLearningIfDue(admin.familyId).catch((err) => console.warn("[templateLearning] run failed", err instanceof Error ? err.message : String(err)));
    await runTemplateAutoUpdateIfDue(admin.familyId);
    return getTemplateAutoUpdateState(admin.familyId);
  });

export const acknowledgeTemplateAutoUpdatesFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ ids: z.array(z.string().uuid()).max(50).optional() }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await acknowledgeTemplateAutoUpdates(admin.familyId, data.ids);
    return getTemplateAutoUpdateState(admin.familyId);
  });

export const revertTemplateAutoUpdateFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await revertTemplateAutoUpdate(admin.familyId, admin.userId, data.id);
    return getTemplateAutoUpdateState(admin.familyId);
  });

export const setTemplateAutoUpdateModeFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ mode: z.enum(["off", "relaxed", "standard", "max"]) }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await setTemplateAutoUpdateMode(admin.familyId, data.mode);
    return getTemplateAutoUpdateState(admin.familyId);
  });

export const restoreTemplateSnapshotFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await restoreTemplateSnapshot(admin.familyId, data.id);
    return getTemplateAutoUpdateState(admin.familyId);
  });

export const acceptTemplateAutoUpdateProposalFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await acceptTemplateAutoUpdateProposal(admin.familyId, data.id);
    return getTemplateAutoUpdateState(admin.familyId);
  });

export const dismissTemplateAutoUpdateProposalFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await dismissTemplateAutoUpdateProposal(admin.familyId, admin.userId, data.id);
    return getTemplateAutoUpdateState(admin.familyId);
  });

export const setTemplateAutoUpdateApprovalFn = createServerFn({ method: "POST" })
  .inputValidator((input) => Token.extend({ approval: z.enum(["auto", "proposal"]) }).parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await setTemplateAutoUpdateApproval(admin.familyId, data.approval);
    return getTemplateAutoUpdateState(admin.familyId);
  });

const DayInput = Token.extend({ planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

export const getDayAutoUpdateMarkFn = createServerFn({ method: "POST" })
  .inputValidator((input) => DayInput.parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return getDayAutoUpdateMark(admin.familyId, data.planDate);
  });

export const acknowledgeDayAutoUpdateInPlanFn = createServerFn({ method: "POST" })
  .inputValidator((input) => DayInput.parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    await acknowledgeDayAutoUpdateInPlan(admin.familyId, data.planDate);
    return getDayAutoUpdateStatus(admin.familyId, data.planDate);
  });

/** The bear's status for one day: its own template only (Live always shows one). */
export const getDayAutoUpdateStatusFn = createServerFn({ method: "POST" })
  .inputValidator((input) => DayInput.parse(input))
  .handler(async ({ data }) => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    return getDayAutoUpdateStatus(admin.familyId, data.planDate);
  });
