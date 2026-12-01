/**
 * onboardingPreview — a dry-run of the guided setup for founder review.
 *
 * First principles: the funnel must be reviewable dozens of times without
 * buying anything and without writing a single row. So the whole flow can run
 * against an in-memory state: "save" is a pure reducer here, not an RPC.
 *
 * Pure module. Whether the caller is allowed to see a preview is a server
 * decision (founder check) — this file only builds and advances the state.
 */
import { normalizeBillingAddress, type BillingAddress } from "./billingAddress";
import { onboardingProgress, type OnboardingProgress } from "./onboardingProgress";
import { nextStep, onboardingStep, type OnboardingStepId } from "./onboardingSteps";

export type PreviewMode = "guided" | "parked";

export type PreviewOnboardingState = {
  familyId: string;
  familyName: string | null;
  email: string | null;
  paid: boolean;
  mode: "guided" | "parked" | "free";
  progress: OnboardingProgress;
  address: BillingAddress | null;
  child: {
    displayName: string;
    dateOfBirth: string | null;
    pronouns: string | null;
    diagnosis: string | null;
    sensoryProfile: string | null;
    triggers: string | null;
    calmingStrategies: string | null;
    interests: string | null;
  } | null;
  bear: { name: string; coreDirective: string; soul: string } | null;
  rhythm: {
    timezone: string;
    wakeUpTime: string;
    systemOutputLanguage: string;
    regionCode: string;
  };
  invites: Array<{ email: string; role: string; status: string }>;
  kidViewRoutineDisplay: string;
  /** Always true here — the UI shows the "nothing is saved" banner from this. */
  preview: true;
};

export const PREVIEW_FAMILY_ID = "preview-family";

export function previewOnboardingState(
  mode: PreviewMode,
  language: "de" | "en" = "de",
): PreviewOnboardingState {
  return {
    familyId: PREVIEW_FAMILY_ID,
    familyName: null,
    email: null,
    paid: mode === "guided",
    mode,
    progress: onboardingProgress({ currentStep: "welcome", completedSteps: [], skippedSteps: [] }),
    address: null,
    child: null,
    bear: null,
    rhythm: {
      timezone: "Europe/Berlin",
      wakeUpTime: "07:00",
      systemOutputLanguage: language,
      regionCode: language === "en" ? "GB" : "DE",
    },
    invites: [],
    kidViewRoutineDisplay: "expanded",
    preview: true,
  };
}

export type PreviewSavePayload = {
  step: OnboardingStepId;
  goTo: OnboardingStepId;
  later?: boolean;
  address?: BillingAddress;
  child?: Partial<NonNullable<PreviewOnboardingState["child"]>>;
  bear?: Partial<NonNullable<PreviewOnboardingState["bear"]>>;
  rhythm?: Partial<PreviewOnboardingState["rhythm"]>;
  invites?: Array<{ email: string; role: string }>;
  kidViewRoutineDisplay?: string;
};

/** The in-memory equivalent of `saveOnboardingStep` — no I/O, no persistence. */
export function applyPreviewSave(
  state: PreviewOnboardingState,
  payload: PreviewSavePayload,
): PreviewOnboardingState {
  const later = Boolean(payload.later) && onboardingStep(payload.step).optional;
  const completed = new Set(state.progress.completed);
  const skipped = new Set(state.progress.skipped);
  if (later) {
    skipped.add(payload.step);
    completed.delete(payload.step);
  } else {
    completed.add(payload.step);
    skipped.delete(payload.step);
  }

  const next: PreviewOnboardingState = {
    ...state,
    progress: onboardingProgress({
      currentStep: payload.goTo,
      completedSteps: [...completed],
      skippedSteps: [...skipped],
    }),
  };

  if (later) return next;

  if (payload.address) next.address = normalizeBillingAddress(payload.address);
  if (payload.child) {
    next.child = {
      displayName: payload.child.displayName ?? state.child?.displayName ?? "",
      dateOfBirth: payload.child.dateOfBirth ?? null,
      pronouns: payload.child.pronouns ?? null,
      diagnosis: payload.child.diagnosis ?? null,
      sensoryProfile: payload.child.sensoryProfile ?? null,
      triggers: payload.child.triggers ?? null,
      calmingStrategies: payload.child.calmingStrategies ?? null,
      interests: payload.child.interests ?? null,
    };
  }
  if (payload.bear) {
    next.bear = {
      name: payload.bear.name ?? state.bear?.name ?? "",
      coreDirective: payload.bear.coreDirective ?? state.bear?.coreDirective ?? "",
      soul: payload.bear.soul ?? state.bear?.soul ?? "",
    };
  }
  if (payload.rhythm) next.rhythm = { ...state.rhythm, ...payload.rhythm };
  if (payload.invites) {
    next.invites = payload.invites.map((invite) => ({
      email: invite.email,
      role: invite.role,
      status: "pending",
    }));
  }
  if (payload.kidViewRoutineDisplay) next.kidViewRoutineDisplay = payload.kidViewRoutineDisplay;
  return next;
}

/** "Finish" in preview: mark complete without touching a database. */
export function completePreview(state: PreviewOnboardingState): PreviewOnboardingState {
  return {
    ...state,
    progress: onboardingProgress({
      currentStep: "done",
      completedSteps: state.progress.completed,
      skippedSteps: state.progress.skipped,
      completedAt: new Date().toISOString(),
    }),
  };
}

/** Convenience for tests and the review banner: the step after this one. */
export function previewNextStep(state: PreviewOnboardingState): OnboardingStepId {
  return nextStep(state.progress.step);
}
