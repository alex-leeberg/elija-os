/**
 * onboarding.server.ts — server-only data access for the guided post-purchase
 * setup.
 *
 * Every write is idempotent: the buyer may reload, switch device or come back
 * days later, and the same step must simply overwrite its own row. Progress is
 * persisted per family (not per browser) so resuming works everywhere.
 *
 * Never import from client code (filename is client-blocked).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  isBillingAddressComplete,
  normalizeBillingAddress,
  type BillingAddress,
} from "@elija-os/core/onboarding/billingAddress";
import { normalizeBearName } from "@elija-os/core/onboarding/bearIdentity";
import {
  onboardingProgress,
  type OnboardingProgress,
} from "@elija-os/core/onboarding/onboardingProgress";
import {
  isOnboardingStep,
  onboardingStep,
  type OnboardingStepId,
} from "@elija-os/core/onboarding/onboardingSteps";
import { resolveOnboardingGate } from "@elija-os/core/onboarding/onboardingGate";
import {
  previewOnboardingState,
  type PreviewMode,
} from "@elija-os/core/onboarding/onboardingPreview";
import {
  summarizeFunnel,
  type FunnelRow,
  type FunnelSummary,
} from "@elija-os/core/onboarding/funnelSummary";
import { isDemoSandboxFamily } from "@/lib/demo/sandboxPolicy";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { getBillingCustomer, stripeClient, stripeConfigured } from "./billing.server";

const admin = () => supabaseAdmin as any;

/**
 * Observability: without a trail we cannot tell whether buyers get through the
 * funnel. Never load-bearing — an audit hiccup must not break the buyer's step.
 */
async function logOnboardingAudit(
  familyId: string,
  userId: string,
  action: string,
  metadata: Record<string, unknown> = {},
) {
  try {
    await admin().from("audit_events").insert({
      family_id: familyId,
      actor_user_id: userId,
      action,
      entity_table: "family_onboarding",
      entity_id: familyId,
      metadata,
    });
  } catch {
    /* observability only */
  }
}

export type OnboardingChildDraft = {
  displayName: string;
  dateOfBirth: string | null;
  pronouns: string | null;
  diagnosis: string | null;
  sensoryProfile: string | null;
  triggers: string | null;
  calmingStrategies: string | null;
  interests: string | null;
};

export type OnboardingBearDraft = {
  name: string;
  coreDirective: string;
  soul: string;
};

export type OnboardingRhythmDraft = {
  timezone: string;
  wakeUpTime: string;
  systemOutputLanguage: string;
  regionCode: string;
};

export type OnboardingState = {
  familyId: string;
  familyName: string | null;
  email: string | null;
  paid: boolean;
  mode: "guided" | "parked" | "free";
  progress: OnboardingProgress;
  address: BillingAddress | null;
  child: OnboardingChildDraft | null;
  bear: OnboardingBearDraft | null;
  rhythm: OnboardingRhythmDraft;
  invites: Array<{ email: string; role: string; status: string }>;
  kidViewRoutineDisplay: string;
};

async function ensureRecord(familyId: string) {
  const { data } = await admin()
    .from("family_onboarding")
    .select("current_step, completed_steps, skipped_steps, completed_at")
    .eq("family_id", familyId)
    .maybeSingle();
  if (data) return data;
  await admin()
    .from("family_onboarding")
    .upsert({ family_id: familyId }, { onConflict: "family_id" });
  return { current_step: "welcome", completed_steps: [], skipped_steps: [], completed_at: null };
}

function asStepList(raw: unknown): OnboardingStepId[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isOnboardingStep);
}

export async function loadOnboardingState(accessToken: string): Promise<OnboardingState> {
  const who = await getVerifiedAdminFamily(accessToken);
  const familyId = who.familyId;

  const [record, billing, addressRow, childRow, bearRow, settingsRow, familyRow, inviteRows] =
    await Promise.all([
      ensureRecord(familyId),
      getBillingCustomer(familyId),
      admin().from("billing_addresses").select("*").eq("family_id", familyId).maybeSingle(),
      admin()
        .from("child_profiles")
        .select("*")
        .eq("family_id", familyId)
        .eq("is_deleted", false)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
      admin()
        .from("ai_core_identity")
        .select("name, core_directive")
        .eq("family_id", familyId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin()
        .from("family_settings")
        .select("timezone, wake_up_time, system_output_language, region_code, kid_view_routine_display, metadata")
        .eq("family_id", familyId)
        .maybeSingle(),
      admin().from("families").select("name").eq("id", familyId).maybeSingle(),
      admin()
        .from("family_invites")
        .select("email, role, accepted_at, revoked_at")
        .eq("family_id", familyId)
        .order("created_at", { ascending: true })
        .limit(20),
    ]);

  const paid = Boolean(billing.setupPaidAt);
  const progress = onboardingProgress({
    currentStep: record.current_step,
    completedSteps: asStepList(record.completed_steps),
    skippedSteps: asStepList(record.skipped_steps),
    completedAt: record.completed_at,
  });

  const address = addressRow?.data
    ? normalizeBillingAddress({
        name: addressRow.data.name,
        company: addressRow.data.company,
        line1: addressRow.data.line1,
        line2: addressRow.data.line2,
        postalCode: addressRow.data.postal_code,
        city: addressRow.data.city,
        country: addressRow.data.country,
        vatId: addressRow.data.vat_id,
      })
    : null;

  const child = childRow?.data
    ? {
        displayName: childRow.data.display_name ?? "",
        dateOfBirth: childRow.data.date_of_birth ?? null,
        pronouns: childRow.data.pronouns ?? null,
        diagnosis: childRow.data.diagnosis ?? null,
        sensoryProfile: childRow.data.sensory_profile ?? null,
        triggers: childRow.data.triggers ?? null,
        calmingStrategies: childRow.data.calming_strategies ?? null,
        interests: childRow.data.interests ?? null,
      }
    : null;

  const settings = settingsRow?.data ?? null;
  const soul =
    (settings?.metadata && typeof settings.metadata === "object"
      ? (settings.metadata as any).bear_soul
      : null) ?? null;

  return {
    familyId,
    familyName: familyRow?.data?.name ?? null,
    email: who.email ?? null,
    paid,
    mode: resolveOnboardingGate({
      paid,
      onboardingComplete: progress.isComplete,
      isDemoTenant: isDemoSandboxFamily(familyId),
      isFounder: Boolean((who as any).isFounder),
    }),
    progress,
    address,
    child,
    bear: bearRow?.data
      ? {
          name: bearRow.data.name ?? "",
          coreDirective: bearRow.data.core_directive ?? "",
          soul: typeof soul === "string" ? soul : "",
        }
      : null,
    rhythm: {
      timezone: settings?.timezone ?? "Europe/Berlin",
      wakeUpTime: (settings?.wake_up_time ?? "07:00").slice(0, 5),
      systemOutputLanguage: settings?.system_output_language ?? "de",
      regionCode: settings?.region_code ?? "DE",
    },
    invites: (inviteRows?.data ?? []).map((row: any) => ({
      email: row.email,
      role: row.role,
      status: row.revoked_at ? "revoked" : row.accepted_at ? "accepted" : "pending",
    })),
    kidViewRoutineDisplay: settings?.kid_view_routine_display ?? "expanded",
  };
}

async function advance(
  familyId: string,
  userId: string,
  step: OnboardingStepId,
  outcome: "completed" | "skipped",
  goTo: OnboardingStepId,
) {
  const record = await ensureRecord(familyId);
  const completed = new Set(asStepList(record.completed_steps));
  const skipped = new Set(asStepList(record.skipped_steps));
  if (outcome === "completed") {
    completed.add(step);
    skipped.delete(step);
  } else {
    skipped.add(step);
    completed.delete(step);
  }
  await admin()
    .from("family_onboarding")
    .upsert(
      {
        family_id: familyId,
        current_step: goTo,
        completed_steps: [...completed],
        skipped_steps: [...skipped],
        updated_by: userId,
      },
      { onConflict: "family_id" },
    );
}

export type SaveStepPayload = {
  step: OnboardingStepId;
  /** Optional steps may be postponed; required ones may not. */
  later?: boolean;
  /** The step the buyer should see next (validated against the step list). */
  goTo: OnboardingStepId;
  address?: BillingAddress;
  child?: Partial<OnboardingChildDraft>;
  bear?: Partial<OnboardingBearDraft>;
  rhythm?: Partial<OnboardingRhythmDraft>;
  invites?: Array<{ email: string; role: "admin" | "caregiver" }>;
  kidViewRoutineDisplay?: string;
};

export async function saveOnboardingStep(
  accessToken: string,
  payload: SaveStepPayload,
): Promise<OnboardingState> {
  const who = await getVerifiedAdminFamily(accessToken);
  if (who.role !== "admin") throw new Error("family-admin-required");
  const familyId = who.familyId;
  const step = payload.step;

  if (payload.later && !onboardingStep(step).optional) throw new Error("step-required");

  if (!payload.later) {
    if (step === "billing") await writeAddress(familyId, who.userId, payload.address);
    if (step === "child") await writeChild(familyId, who.userId, payload.child);
    if (step === "bear") await writeBear(familyId, who.userId, payload.bear);
    if (step === "rhythm") await writeRhythm(familyId, who.userId, payload.rhythm);
    if (step === "family")
      await writeInvites(
        familyId,
        who.userId,
        Boolean((who as any).isSuperAdmin),
        payload.invites ?? [],
      );
    if (step === "kidview")
      await writeKidView(familyId, who.userId, payload.kidViewRoutineDisplay);
  }

  await advance(familyId, who.userId, step, payload.later ? "skipped" : "completed", payload.goTo);
  await logOnboardingAudit(
    familyId,
    who.userId,
    payload.later ? "onboarding_step_skipped" : "onboarding_step_completed",
    { step, goTo: payload.goTo },
  );
  return loadOnboardingState(accessToken);
}

async function writeAddress(
  familyId: string,
  userId: string,
  input: BillingAddress | undefined,
) {
  if (!input || !isBillingAddressComplete(input)) throw new Error("billing-address-incomplete");
  const value = normalizeBillingAddress(input);
  await admin()
    .from("billing_addresses")
    .upsert(
      {
        family_id: familyId,
        name: value.name,
        company: value.company,
        line1: value.line1,
        line2: value.line2,
        postal_code: value.postalCode,
        city: value.city,
        country: value.country,
        vat_id: value.vatId,
        updated_by: userId,
      },
      { onConflict: "family_id" },
    );

  // Mirror onto Stripe so the accounting export has the address too. A Stripe
  // hiccup must never lose the buyer's typing, so this is best-effort.
  if (!stripeConfigured()) return;
  try {
    const billing = await getBillingCustomer(familyId);
    if (!billing.stripeCustomerId) return;
    await stripeClient().customers.update(billing.stripeCustomerId, {
      name: value.company ?? value.name,
      address: {
        line1: value.line1,
        line2: value.line2 ?? undefined,
        postal_code: value.postalCode,
        city: value.city,
        country: value.country,
      },
      metadata: { invoice_name: value.name, vat_id: value.vatId ?? "" },
    } as any);
  } catch {
    /* address is persisted locally; Stripe sync is not load-bearing */
  }
}

function text(value: string | null | undefined, max = 2000): string | null {
  const trimmed = (value ?? "").trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : null;
}

async function writeChild(
  familyId: string,
  userId: string,
  input: Partial<OnboardingChildDraft> | undefined,
) {
  const displayName = (input?.displayName ?? "").trim().slice(0, 60);
  if (displayName.length < 2) throw new Error("child-name-required");

  const patch = {
    display_name: displayName,
    date_of_birth: text(input?.dateOfBirth, 10),
    pronouns: text(input?.pronouns, 40),
    diagnosis: text(input?.diagnosis),
    sensory_profile: text(input?.sensoryProfile),
    triggers: text(input?.triggers),
    calming_strategies: text(input?.calmingStrategies),
    interests: text(input?.interests),
    updated_by: userId,
  };

  const { data: existing } = await admin()
    .from("child_profiles")
    .select("id")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    await admin().from("child_profiles").update(patch).eq("id", existing.id);
    return;
  }
  await admin()
    .from("child_profiles")
    .insert({ ...patch, family_id: familyId, created_by: userId, is_active: true });
}

async function writeBear(
  familyId: string,
  userId: string,
  input: Partial<OnboardingBearDraft> | undefined,
) {
  const name = normalizeBearName(input?.name);
  if (name.length < 2) throw new Error("bear-name-required");
  const coreDirective = text(input?.coreDirective, 4000);
  if (!coreDirective) throw new Error("bear-directive-required");

  // The identity table is versioned. Stepping back and forth must not create a
  // pile of identical versions, so only a real change writes one.
  const { data: current } = await admin()
    .from("ai_core_identity")
    .select("name, core_directive")
    .eq("family_id", familyId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const changed = current?.name !== name || current?.core_directive !== coreDirective;
  if (changed) {
    await admin().from("ai_core_identity").insert({
      family_id: familyId,
      name,
      core_directive: coreDirective,
      change_note: "onboarding",
      created_by: userId,
    });
  }

  const soul = text(input?.soul, 4000);
  const { data: settings } = await admin()
    .from("family_settings")
    .select("metadata")
    .eq("family_id", familyId)
    .maybeSingle();
  const metadata = {
    ...(settings?.metadata && typeof settings.metadata === "object" ? settings.metadata : {}),
    bear_soul: soul,
  };
  await admin()
    .from("family_settings")
    .upsert({ family_id: familyId, metadata, updated_by: userId }, { onConflict: "family_id" });
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

async function writeRhythm(
  familyId: string,
  userId: string,
  input: Partial<OnboardingRhythmDraft> | undefined,
) {
  const wake = (input?.wakeUpTime ?? "").trim();
  if (!TIME.test(wake)) throw new Error("wake-time-invalid");
  const timezone = (input?.timezone ?? "Europe/Berlin").trim().slice(0, 64);
  const language = (input?.systemOutputLanguage ?? "de").trim().slice(0, 8);
  const region = (input?.regionCode ?? "DE").trim().toUpperCase().slice(0, 8);

  await admin().from("family_settings").upsert(
    {
      family_id: familyId,
      timezone,
      wake_up_time: `${wake}:00`,
      system_output_language: language,
      region_code: region,
      updated_by: userId,
    },
    { onConflict: "family_id" },
  );
}

/**
 * Invitations grant access to a child's medical day, so the funnel uses the
 * same rules as the settings screen: only the family creator may invite, every
 * invitation is attributed, and a repeated address updates its own row instead
 * of piling up duplicates.
 */
async function writeInvites(
  familyId: string,
  userId: string,
  isSuperAdmin: boolean,
  invites: Array<{ email: string; role: "admin" | "caregiver" }>,
) {
  const clean = invites
    .map((invite) => ({
      email: invite.email.trim().toLowerCase().slice(0, 200),
      role: invite.role === "admin" ? "admin" : "caregiver",
    }))
    .filter((invite) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(invite.email))
    .slice(0, 10);
  if (clean.length === 0) return;
  if (!isSuperAdmin) throw new Error("super-admin-required");

  for (const invite of clean) {
    const { data: existing } = await admin()
      .from("family_invites")
      .select("id")
      .eq("family_id", familyId)
      .eq("email", invite.email)
      .is("accepted_at", null)
      .maybeSingle();

    if (existing?.id) {
      await admin()
        .from("family_invites")
        .update({ role: invite.role, revoked_at: null, updated_by: userId })
        .eq("id", existing.id);
    } else {
      await admin().from("family_invites").insert({
        family_id: familyId,
        email: invite.email,
        role: invite.role,
        invited_by: userId,
        created_by: userId,
        updated_by: userId,
      });
    }

    await logOnboardingAudit(familyId, userId, "family_invite_created", {
      email: invite.email,
      role: invite.role,
      source: "onboarding",
    });
  }
}

async function writeKidView(familyId: string, userId: string, display: string | undefined) {
  const value = display === "compact" ? "compact" : "expanded";
  await admin()
    .from("family_settings")
    .upsert(
      { family_id: familyId, kid_view_routine_display: value, updated_by: userId },
      { onConflict: "family_id" },
    );
}

export async function completeOnboarding(accessToken: string): Promise<OnboardingState> {
  const who = await getVerifiedAdminFamily(accessToken);
  if (who.role !== "admin") throw new Error("family-admin-required");
  await ensureRecord(who.familyId);
  await admin()
    .from("family_onboarding")
    .upsert(
      {
        family_id: who.familyId,
        current_step: "done",
        completed_at: new Date().toISOString(),
        updated_by: who.userId,
      },
      { onConflict: "family_id" },
    );
  await logOnboardingAudit(who.familyId, who.userId, "onboarding_completed", {
    skipped: (await ensureRecord(who.familyId)).skipped_steps ?? [],
  });
  return loadOnboardingState(accessToken);
}

/* ------------------------------------------------------------------ */
/* Founder review tooling                                             */
/* ------------------------------------------------------------------ */

function assertFounder(who: unknown): void {
  if (!Boolean((who as any)?.isFounder)) throw new Error("founder-required");
}

/**
 * A read-only dry run of the funnel. Nothing is written: the returned state is
 * built in memory and the client drives it with the pure preview reducer.
 */
export async function loadOnboardingPreview(
  accessToken: string,
  mode: PreviewMode,
  language: "de" | "en",
) {
  const who = await getVerifiedAdminFamily(accessToken);
  assertFounder(who);
  return previewOnboardingState(mode, language);
}

/** Founder board: did buyers get through, and who is stuck? */
export async function loadOnboardingFunnel(accessToken: string): Promise<FunnelSummary> {
  const who = await getVerifiedAdminFamily(accessToken);
  assertFounder(who);

  const [{ data: customers }, { data: records }, { data: families }] = await Promise.all([
    admin().from("billing_customers").select("family_id, setup_paid_at, email"),
    admin()
      .from("family_onboarding")
      .select("family_id, current_step, completed_steps, skipped_steps, completed_at"),
    admin().from("families").select("id, name"),
  ]);

  const recordFor = new Map<string, any>(
    (records ?? []).map((row: any) => [row.family_id, row]),
  );
  const nameFor = new Map<string, string | null>(
    (families ?? []).map((row: any) => [row.id, row.name ?? null]),
  );

  const rows: FunnelRow[] = (customers ?? [])
    .filter((row: any) => Boolean(row.setup_paid_at))
    .map((row: any) => {
      const record = recordFor.get(row.family_id);
      return {
        familyId: row.family_id,
        familyName: nameFor.get(row.family_id) ?? null,
        email: row.email ?? null,
        paidAt: row.setup_paid_at ?? null,
        currentStep: record?.current_step ?? null,
        completedSteps: record?.completed_steps ?? null,
        skippedSteps: record?.skipped_steps ?? null,
        completedAt: record?.completed_at ?? null,
      };
    });

  return summarizeFunnel(rows, new Date().toISOString());
}

/**
 * Founder self-service: replay the real funnel end-to-end on your OWN family.
 * Only the progress record is reset — child, bear and settings stay untouched.
 */
export async function resetOwnOnboarding(accessToken: string) {
  const who = await getVerifiedAdminFamily(accessToken);
  assertFounder(who);
  if (who.role !== "admin") throw new Error("family-admin-required");
  await admin()
    .from("family_onboarding")
    .upsert(
      {
        family_id: who.familyId,
        current_step: "welcome",
        completed_steps: [],
        skipped_steps: [],
        completed_at: null,
        updated_by: who.userId,
      },
      { onConflict: "family_id" },
    );
  await logOnboardingAudit(who.familyId, who.userId, "onboarding_reset", { source: "founder" });
  return { familyId: who.familyId };
}
