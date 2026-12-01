/**
 * onboarding.functions.ts — RPC surface for the guided post-purchase setup.
 *
 * Thin wrappers only: every implementation lives in `onboarding.server.ts`
 * (client-blocked). Each call re-verifies the caller as a family admin, so the
 * flow cannot be driven for somebody else's household.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { ONBOARDING_STEPS } from "@elija-os/core/onboarding/onboardingSteps";

const StepId = z.enum(ONBOARDING_STEPS);

const AddressSchema = z.object({
  name: z.string(),
  company: z.string().nullable().optional(),
  line1: z.string(),
  line2: z.string().nullable().optional(),
  postalCode: z.string(),
  city: z.string(),
  country: z.string(),
  vatId: z.string().nullable().optional(),
});

const SaveSchema = z.object({
  accessToken: z.string().min(1),
  step: StepId,
  goTo: StepId,
  later: z.boolean().optional(),
  address: AddressSchema.optional(),
  child: z
    .object({
      displayName: z.string().optional(),
      dateOfBirth: z.string().nullable().optional(),
      pronouns: z.string().nullable().optional(),
      diagnosis: z.string().nullable().optional(),
      sensoryProfile: z.string().nullable().optional(),
      triggers: z.string().nullable().optional(),
      calmingStrategies: z.string().nullable().optional(),
      interests: z.string().nullable().optional(),
    })
    .optional(),
  bear: z
    .object({
      name: z.string().optional(),
      coreDirective: z.string().optional(),
      soul: z.string().optional(),
    })
    .optional(),
  rhythm: z
    .object({
      timezone: z.string().optional(),
      wakeUpTime: z.string().optional(),
      systemOutputLanguage: z.string().optional(),
      regionCode: z.string().optional(),
    })
    .optional(),
  invites: z
    .array(z.object({ email: z.string(), role: z.enum(["admin", "caregiver"]) }))
    .max(10)
    .optional(),
  kidViewRoutineDisplay: z.string().optional(),
});

export const getOnboardingStateFn = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ accessToken: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const { loadOnboardingState } = await import("./onboarding.server");
    return loadOnboardingState(data.accessToken);
  });

export const saveOnboardingStepFn = createServerFn({ method: "POST" })
  .inputValidator((data) => SaveSchema.parse(data))
  .handler(async ({ data }) => {
    const { saveOnboardingStep } = await import("./onboarding.server");
    const { accessToken, ...payload } = data;
    return saveOnboardingStep(accessToken, payload as never);
  });

export const completeOnboardingFn = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ accessToken: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const { completeOnboarding } = await import("./onboarding.server");
    return completeOnboarding(data.accessToken);
  });

/** Founder-only dry run: builds a sample state, writes nothing. */
export const previewOnboardingFn = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    z
      .object({
        accessToken: z.string().min(1),
        mode: z.enum(["guided", "parked"]),
        language: z.enum(["de", "en"]).default("de"),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { loadOnboardingPreview } = await import("./onboarding.server");
    return loadOnboardingPreview(data.accessToken, data.mode, data.language);
  });

/** Founder-only board: who paid, where they are, who is stuck. */
export const getOnboardingFunnelFn = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ accessToken: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const { loadOnboardingFunnel } = await import("./onboarding.server");
    return loadOnboardingFunnel(data.accessToken);
  });

/** Founder-only: replay the real funnel on your own family. */
export const resetOwnOnboardingFn = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ accessToken: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const { resetOwnOnboarding } = await import("./onboarding.server");
    return resetOwnOnboarding(data.accessToken);
  });
