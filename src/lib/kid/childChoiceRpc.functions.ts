/**
 * Thin serverFn wrappers for the child's veto & choice feature.
 *
 * Lives in `src/lib/` (not `src/server/`) so client components may import it;
 * the server-only module is loaded inside each handler.
 * Module scope holds nothing but imports, schemas and the declarations.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const load = () => import("@/server/childChoice.server");

const AccessTokenSchema = z.object({ accessToken: z.string().min(1) });

export const getChildChoiceCatalogueFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => (await load()).getChildChoiceCatalogue(data.accessToken));

/** Spoonfeeding — every activity's steps in one call (see getKidMicroSteps). */
export const getKidMicroStepsFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessTokenSchema.parse(data))
  .handler(async ({ data }) => (await load()).getKidMicroSteps(data.accessToken));

export const applyChildVetoFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      vetoedItemId: z.string().uuid(),
      chosenConceptId: z.string().uuid(),
      elapsedSeconds: z.number().min(0).max(86_400).optional(),
      categoryTag: z.string().max(120).nullable().optional(),
      locale: z.enum(["de", "en"]).optional(),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    (await load()).applyChildVeto(data.accessToken, {
      vetoedItemId: data.vetoedItemId,
      chosenConceptId: data.chosenConceptId,
      elapsedSeconds: data.elapsedSeconds,
      categoryTag: data.categoryTag ?? null,
      locale: data.locale,
    }),
  );

export const insertChildFlowFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      activeItemId: z.string().uuid(),
      chosenConceptId: z.string().uuid(),
      idempotencyKey: z.string().min(8).max(120),
      categoryTag: z.string().max(120).nullable().optional(),
      locale: z.enum(["de", "en"]).optional(),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    (await load()).insertChildFlow(data.accessToken, {
      activeItemId: data.activeItemId,
      chosenConceptId: data.chosenConceptId,
      idempotencyKey: data.idempotencyKey,
      categoryTag: data.categoryTag ?? null,
      locale: data.locale,
    }),
  );

export const clearChildVetoFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({ plannedDayItemId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data }) =>
    (await load()).clearChildVeto(data.accessToken, { plannedDayItemId: data.plannedDayItemId }),
  );

export const setChildChoiceReleaseFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      conceptId: z.string().uuid(),
      released: z.boolean().nullable(),
      propagateToAllFamilies: z.boolean().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    (await load()).setChildChoiceRelease(data.accessToken, {
      conceptId: data.conceptId,
      released: data.released,
      propagateToAllFamilies: data.propagateToAllFamilies,
    }),
  );

export const acceptChildChoiceEnergyProposalFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      conceptId: z.string().uuid(),
      delta: z.number().int().min(-3).max(3),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    (await load()).acceptChildChoiceEnergyProposal(data.accessToken, {
      conceptId: data.conceptId,
      delta: data.delta,
    }),
  );

export const delayCurrentActivityFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    AccessTokenSchema.extend({
      plannedDayItemId: z.string().uuid(),
      idempotencyKey: z.string().min(8).max(120),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    (await load()).delayCurrentActivity(data.accessToken, {
      plannedDayItemId: data.plannedDayItemId,
      idempotencyKey: data.idempotencyKey,
    }),
  );
