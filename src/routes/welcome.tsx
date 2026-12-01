/**
 * `/welcome` — the guided setup right after checkout.
 *
 * First principles: the moment Stripe hands the buyer back, they have paid but
 * own nothing yet — no child name, no bear, no rhythm. Dropping them into
 * Settings leaves them unable to tell whether the purchase even worked. So this
 * route is the FIRST thing after Stripe, it cannot be dismissed while setup is
 * open, and every step is persisted server-side so any device resumes here.
 *
 * Two worlds live here (see `resolveOnboardingGate`):
 *  - paid + unfinished → `guided`: non-dismissable step flow.
 *  - account without purchase → `parked`: a calm parking spot with "resume
 *    purchase" and "back to the demo". Closable on purpose.
 *
 * `ssr: false`: the Supabase session lives in `localStorage`.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { SmartInput, SmartTextarea } from "@/components/ui/smart-input";
import { ContactDrawer } from "@/components/support/ContactDrawer";
import { FounderEditProvider } from "@/components/founder/FounderEditProvider";
import { FounderFunnelBar } from "@/components/onboarding/FounderFunnelBar";
import {
  FounderFunnelProvider,
  useFounderFunnel,
} from "@/components/onboarding/founderFunnelState";
import { useOnboardingCopy } from "@/lib/onboarding/useOnboardingCopy";
import {
  BearBox,
  InputCard,
  OnboardingFooter,
} from "@/components/onboarding/OnboardingChrome";
import i18n from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import {
  completeOnboardingFn,
  getOnboardingStateFn,
  previewOnboardingFn,
  saveOnboardingStepFn,
} from "@/server/onboarding.functions";
import {
  CHECKOUT_POLL_MS,
  isCheckoutSuccessMarker,
  resolveCheckoutWait,
  shouldPollCheckout,
  type CheckoutWait,
} from "@elija-os/core/onboarding/checkoutConfirmation";
import {
  applyPreviewSave,
  type PreviewMode,
  type PreviewSavePayload,
} from "@elija-os/core/onboarding/onboardingPreview";
import {
  billingAddressErrors,
  normalizeBillingAddress,
  type BillingAddress,
} from "@elija-os/core/onboarding/billingAddress";
import {
  BEAR_NAME_SUGGESTIONS,
  defaultCoreDirective,
  defaultSoul,
  isBearNameValid,
} from "@elija-os/core/onboarding/bearIdentity";
import {
  nextStep,
  previousStep,
  onboardingStep,
  type OnboardingStepId,
} from "@elija-os/core/onboarding/onboardingSteps";

type OnboardingState = Awaited<ReturnType<typeof getOnboardingStateFn>>;

export const Route = createFileRoute("/welcome")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Set up Elija OS · Welcome" },
      {
        name: "description",
        content:
          "Guided setup after your purchase: invoice details, your child's profile, your bear and your family rhythm.",
      },
      { property: "og:title", content: "Set up Elija OS · Welcome" },
      {
        property: "og:description",
        content: "Guided setup after your Elija OS purchase.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  errorComponent: () => (
    <main className="flex min-h-dvh items-center justify-center bg-auth-surface px-6 text-center">
      <p className="text-base text-auth-surface-foreground">
        {i18n.t("onboarding:shell.loadFailed")}
      </p>
    </main>
  ),
  notFoundComponent: () => (
    <main className="flex min-h-dvh items-center justify-center bg-auth-surface px-6 text-center">
      <p className="text-base text-auth-surface-foreground">
        {i18n.t("onboarding:shell.loadFailed")}
      </p>
    </main>
  ),
  component: WelcomePage,
});

const EMPTY_ADDRESS: BillingAddress = normalizeBillingAddress({
  name: "",
  line1: "",
  postalCode: "",
  city: "",
  country: "DE",
});

function WelcomePage() {
  const { t } = useTranslation(["onboarding", "common"]);
  const navigate = useNavigate();

  const [state, setState] = useState<OnboardingState | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState("");
  const [contactOpen, setContactOpen] = useState(false);
  /** How long we have already waited for the payment webhook. */
  const [waitedMs, setWaitedMs] = useState(0);

  const params = useMemo(
    () => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search),
    [],
  );
  const previewMode = useMemo<PreviewMode | null>(() => {
    const raw = params.get("preview");
    return raw === "guided" || raw === "parked" ? raw : null;
  }, [params]);
  const justCheckedOut = !previewMode && isCheckoutSuccessMarker(params.get("checkout"));

  const load = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) {
      void navigate({ to: "/login", search: { next: "/welcome" } as never, replace: true });
      return;
    }
    try {
      if (previewMode) {
        const language = i18n.language?.startsWith("en") ? "en" : "de";
        const preview = await previewOnboardingFn({
          data: { accessToken, mode: previewMode, language },
        });
        setState(preview as unknown as OnboardingState);
        return;
      }
      setState(await getOnboardingStateFn({ data: { accessToken } }));
    } catch {
      setFailed(true);
    }
  }, [navigate, previewMode]);

  useEffect(() => {
    void load();
  }, [load]);

  const wait: CheckoutWait = state
    ? resolveCheckoutWait({ paid: state.paid, justCheckedOut, elapsedMs: waitedMs })
    : "settled";

  // Coming back from Stripe can beat our own webhook. Poll instead of scaring
  // the buyer with "the purchase was not completed".
  useEffect(() => {
    if (!shouldPollCheckout(wait)) return;
    const timer = window.setTimeout(() => {
      setWaitedMs((ms) => ms + CHECKOUT_POLL_MS);
      void load();
    }, CHECKOUT_POLL_MS);
    return () => window.clearTimeout(timer);
  }, [wait, waitedMs, load]);

  // Guided mode owns the screen: no back-navigation out of the flow, no
  // accidental swipe back into a half-configured app. In founder preview the
  // exit must stay available.
  useEffect(() => {
    if (previewMode || state?.mode !== "guided") return;
    const block = () => window.history.pushState(null, "", window.location.href);
    block();
    window.addEventListener("popstate", block);
    return () => window.removeEventListener("popstate", block);
  }, [previewMode, state?.mode]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    void navigate({ to: "/login", replace: true });
  }, [navigate]);

  const saveStep = useCallback(
    async (payload: PreviewSavePayload) => {
      if (previewMode) {
        setState((prev) =>
          prev
            ? (applyPreviewSave(prev as never, payload) as unknown as OnboardingState)
            : prev,
        );
        return;
      }
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      setState(await saveOnboardingStepFn({ data: { accessToken, ...payload } as never }));
    },
    [previewMode],
  );

  const finish = useCallback(async () => {
    if (previewMode) {
      void navigate({ to: "/admin/settings", replace: true });
      return;
    }
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    await completeOnboardingFn({ data: { accessToken } });
    // Land on the day plan: the screen the last step actually tells them to open.
    void navigate({ to: "/admin/plan", replace: true });
  }, [navigate, previewMode]);

  if (failed) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-auth-surface px-6 text-center">
        <p className="text-base text-auth-surface-foreground">
          {t("onboarding:shell.loadFailed")}
        </p>
      </main>
    );
  }

  if (!state) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-auth-surface px-6 text-center">
        <p className="text-base text-auth-surface-foreground">{t("onboarding:shell.loading")}</p>
      </main>
    );
  }

  if (!previewMode && state.mode === "free") {
    return <Redirecting to="/admin" />;
  }

  const onExit = previewMode ? () => void navigate({ to: "/admin/settings" }) : undefined;

  return (
    <FounderEditProvider>
      <FounderFunnelProvider initialBypass={previewMode !== null}>
        <main className="min-h-dvh bg-auth-surface px-4 py-8">
          <div className="mx-auto grid w-full max-w-xl gap-4">
            {wait === "confirming" ? (
              <>
                <ConfirmingCard />
                <FounderScreenBar screen="confirming" onExit={onExit} />
              </>
            ) : state.mode === "parked" ? (
              <>
                <ParkedCard
                  stalled={wait === "timeout"}
                  onDemo={() => navigate({ to: "/demo" })}
                  onContact={() => setContactOpen(true)}
                />
                <FounderScreenBar screen="parked" onExit={onExit} />
              </>
            ) : (
              <GuidedFlow
                state={state}
                onSave={saveStep}
                onFinish={finish}
                error={error}
                onError={setError}
                onSignOut={signOut}
                onContact={() => setContactOpen(true)}
                onExit={onExit}
              />
            )}
          </div>
          <ContactDrawer open={contactOpen} onOpenChange={setContactOpen} />
        </main>
      </FounderFunnelProvider>
    </FounderEditProvider>
  );
}

/**
 * The founder strip for one screen. Lives at the BOTTOM of every funnel page so
 * the buyer's view is never pushed down by founder tooling.
 */
function FounderScreenBar({
  screen,
  onExit,
}: {
  screen: Parameters<typeof useOnboardingCopy>[0];
  onExit?: () => void;
}) {
  const copy = useOnboardingCopy(screen);
  return (
    <FounderFunnelBar
      slug={copy.slug}
      locale={copy.locale}
      exists={copy.exists}
      onExit={onExit}
    />
  );
}

/** The wait between "paid at Stripe" and "our webhook confirmed it". */
function ConfirmingCard() {
  const { t } = useTranslation(["onboarding"]);
  return (
    <>
      <BearBox>{t("onboarding:confirming.bear")}</BearBox>
      <InputCard
        title={t("onboarding:confirming.title")}
        lead={t("onboarding:confirming.lead")}
      >
        <div
          className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
          role="status"
          aria-label={t("onboarding:confirming.title")}
        >
          <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
        </div>
      </InputCard>
    </>
  );
}

function Redirecting({ to }: { to: string }) {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to, replace: true });
  }, [navigate, to]);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-auth-surface px-6">
      <p className="text-base text-auth-surface-foreground">{i18n.t("onboarding:shell.loading")}</p>
    </main>
  );
}

function ParkedCard({
  stalled = false,
  onDemo,
  onContact,
}: {
  /** We came back from a successful checkout but never saw the payment. */
  stalled?: boolean;
  onDemo: () => void;
  onContact?: () => void;
}) {
  const { t } = useTranslation(["onboarding"]);
  return (
    <>
      <BearBox>{t("onboarding:parked.bear")}</BearBox>
      <InputCard title={t("onboarding:parked.title")} lead={t("onboarding:parked.lead")}>
        {stalled ? (
          <p className="text-base leading-relaxed text-destructive">
            {t("onboarding:confirming.timeout")}
          </p>
        ) : null}
        <Button
          className="h-12 w-full rounded-full text-base"
          onClick={() => {
            window.location.assign("/admin?intent=signup&next=pricing");
          }}
        >
          {t("onboarding:parked.resume")}
        </Button>
        <Button
          variant="secondary"
          className="h-11 w-full rounded-full"
          onClick={onDemo}
        >
          {t("onboarding:parked.demo")}
        </Button>
        {stalled && onContact ? (
          <Button variant="secondary" className="h-11 w-full rounded-full" onClick={onContact}>
            {t("onboarding:shell.contact")}
          </Button>
        ) : null}
      </InputCard>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Guided flow                                                        */
/* ------------------------------------------------------------------ */

function GuidedFlow({
  state,
  onSave,
  onFinish,
  error,
  onError,
  onSignOut,
  onContact,
  onExit,
}: {
  state: OnboardingState;
  /** Persists in the real flow, reduces in-memory in founder preview. */
  onSave: (payload: PreviewSavePayload) => Promise<void>;
  onFinish: () => Promise<void>;
  error: string;
  onError: (message: string) => void;
  onSignOut: () => void;
  onContact: () => void;
  /** Founder preview only — leaves the funnel. */
  onExit?: () => void;
}) {
  const { t } = useTranslation(["onboarding"]);
  const step = state.progress.step as OnboardingStepId;
  const [saving, setSaving] = useState(false);
  // CMS copy for exactly this step, with the shipped translation as the floor.
  const copy = useOnboardingCopy(step);

  const childName = state.child?.displayName ?? "";
  const language = state.rhythm.systemOutputLanguage === "en" ? "en" : "de";

  const [address, setAddress] = useState<BillingAddress>(state.address ?? EMPTY_ADDRESS);
  const [child, setChild] = useState({
    displayName: childName,
    dateOfBirth: state.child?.dateOfBirth ?? "",
    pronouns: state.child?.pronouns ?? "",
    diagnosis: state.child?.diagnosis ?? "",
    sensoryProfile: state.child?.sensoryProfile ?? "",
    triggers: state.child?.triggers ?? "",
    calmingStrategies: state.child?.calmingStrategies ?? "",
    interests: state.child?.interests ?? "",
  });
  const [bear, setBear] = useState({
    name: state.bear?.name ?? "",
    coreDirective: state.bear?.coreDirective ?? "",
    soul: state.bear?.soul ?? "",
  });
  const [rhythm, setRhythm] = useState(state.rhythm);
  const [invites, setInvites] = useState<Array<{ email: string; role: "admin" | "caregiver" }>>([]);
  const [inviteDraft, setInviteDraft] = useState({ email: "", role: "caregiver" as const });
  const [kidView, setKidView] = useState(state.kidViewRoutineDisplay);

  const suggestedDirective = useMemo(
    () => defaultCoreDirective(child.displayName || childName, bear.name, language),
    [bear.name, child.displayName, childName, language],
  );
  const suggestedSoul = useMemo(
    () => defaultSoul(child.displayName || childName, bear.name, language),
    [bear.name, child.displayName, childName, language],
  );

  const save = useCallback(
    async (payload: PreviewSavePayload) => {
      setSaving(true);
      onError("");
      try {
        await onSave(payload);
      } catch (cause) {
        onError(cause instanceof Error ? cause.message : t("onboarding:shell.error"));
      } finally {
        setSaving(false);
      }
    },
    [onError, onSave, t],
  );

  const advance = useCallback(
    (later = false) => save({ step, goTo: nextStep(step), later }),
    [save, step],
  );

  const back = useCallback(
    () => save({ step: previousStep(step), goTo: previousStep(step), later: true }),
    [save, step],
  );

  const finish = onFinish;

  const addressProblems = billingAddressErrors(address);

  return (
    <>
      <BearBox>{copy.bear(t(`onboarding:${step}.bear`))}</BearBox>

      {step === "welcome" ? (
        <InputCard title={copy.title(t("onboarding:welcome.title"))}>
          {/* The CMS row carries the whole founder letter in one field, so
              paragraphs come from blank lines rather than two i18n keys. */}
          {copy
            .lead(`${t("onboarding:welcome.lead")}\n\n${t("onboarding:welcome.lead2")}`)
            .split(/\n{2,}/)
            .map((paragraph, index) => (
              <p key={index} className="text-base leading-relaxed text-slate-700">
                {paragraph}
              </p>
            ))}
          <p className="text-base font-semibold text-slate-800">
            {t("onboarding:welcome.signature")}
          </p>
          <AsyncButton
            className="h-12 w-full rounded-full text-base"
            onClick={() => advance()}
          >
            {t("onboarding:welcome.start")}
          </AsyncButton>
        </InputCard>
      ) : null}

      {step === "billing" ? (
        <InputCard
          title={copy.title(t("onboarding:billing.title"))}
          lead={copy.lead(t("onboarding:billing.lead"))}
        >
          {/* Desktop gets a real two-column address form (postal code next to
              city, as on paper); mobile stays one field per row. */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <SmartInput
                label={t("onboarding:billing.name")}
                required
                value={address.name}
                onChange={(name) => setAddress({ ...address, name })}
                autoComplete="name"
              />
            </div>
            <div className="sm:col-span-2">
              <SmartInput
                label={t("onboarding:billing.company")}
                value={address.company ?? ""}
                onChange={(company) => setAddress({ ...address, company })}
                autoComplete="organization"
              />
            </div>
            <div className="sm:col-span-2">
              <SmartInput
                label={t("onboarding:billing.line1")}
                required
                value={address.line1}
                onChange={(line1) => setAddress({ ...address, line1 })}
                autoComplete="address-line1"
              />
            </div>
            <div className="sm:col-span-2">
              <SmartInput
                label={t("onboarding:billing.line2")}
                value={address.line2 ?? ""}
                onChange={(line2) => setAddress({ ...address, line2 })}
                autoComplete="address-line2"
              />
            </div>
            <SmartInput
              label={t("onboarding:billing.postalCode")}
              required
              value={address.postalCode}
              onChange={(postalCode) => setAddress({ ...address, postalCode })}
              autoComplete="postal-code"
            />
            <SmartInput
              label={t("onboarding:billing.city")}
              required
              value={address.city}
              onChange={(city) => setAddress({ ...address, city })}
              autoComplete="address-level2"
            />
            <SmartInput
              label={t("onboarding:billing.country")}
              required
              value={address.country}
              onChange={(country) => setAddress({ ...address, country })}
              autoCapitalize="characters"
              autoComplete="country"
            />
            <SmartInput
              label={t("onboarding:billing.vatId")}
              value={address.vatId ?? ""}
              onChange={(vatId) => setAddress({ ...address, vatId })}
            />
          </div>
          {addressProblems.length > 0 ? (
            <p className="text-base text-destructive">{t("onboarding:billing.invalid")}</p>
          ) : null}
          <StepNav
            step={step}
            disabled={addressProblems.length > 0}
            onContinue={() => save({ step, goTo: nextStep(step), address })}
            onBack={back}
            onLater={() => advance(true)}
          />
        </InputCard>
      ) : null}


      {step === "child" ? (
        <InputCard
          title={copy.title(t("onboarding:child.title"))}
          lead={copy.lead(t("onboarding:child.lead"))}
        >
          <SmartInput
            label={t("onboarding:child.displayName")}
            value={child.displayName}
            onChange={(displayName) => setChild({ ...child, displayName })}
          />
          <SmartInput
            label={t("onboarding:child.dateOfBirth")}
            value={child.dateOfBirth}
            onChange={(dateOfBirth) => setChild({ ...child, dateOfBirth })}
            placeholder="2016-04-23"
          />
          <SmartInput
            label={t("onboarding:child.pronouns")}
            value={child.pronouns}
            onChange={(pronouns) => setChild({ ...child, pronouns })}
          />
          <SmartTextarea
            label={t("onboarding:child.diagnosis")}
            value={child.diagnosis}
            onChange={(diagnosis) => setChild({ ...child, diagnosis })}
            rows={3}
          />
          <SmartTextarea
            label={t("onboarding:child.sensoryProfile")}
            value={child.sensoryProfile}
            onChange={(sensoryProfile) => setChild({ ...child, sensoryProfile })}
            rows={3}
          />
          <SmartTextarea
            label={t("onboarding:child.triggers")}
            value={child.triggers}
            onChange={(triggers) => setChild({ ...child, triggers })}
            rows={3}
          />
          <SmartTextarea
            label={t("onboarding:child.calmingStrategies")}
            value={child.calmingStrategies}
            onChange={(calmingStrategies) => setChild({ ...child, calmingStrategies })}
            rows={3}
          />
          <SmartTextarea
            label={t("onboarding:child.interests")}
            value={child.interests}
            onChange={(interests) => setChild({ ...child, interests })}
            rows={3}
          />
          {child.displayName.trim().length < 2 ? (
            <p className="text-base text-destructive">{t("onboarding:child.invalid")}</p>
          ) : null}
          <StepNav
            step={step}
            disabled={child.displayName.trim().length < 2}
            onContinue={() => save({ step, goTo: nextStep(step), child })}
            onBack={back}
            onLater={() => advance(true)}
          />
        </InputCard>
      ) : null}

      {step === "bear" ? (
        <InputCard
          title={copy.title(t("onboarding:bear.title"))}
          lead={copy.lead(t("onboarding:bear.lead"))}
        >
          <SmartInput
            label={t("onboarding:bear.name")}
            value={bear.name}
            onChange={(name) => setBear({ ...bear, name })}
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              {t("onboarding:bear.suggestions")}
            </span>
            {BEAR_NAME_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setBear({ ...bear, name: suggestion })}
                className="min-h-11 rounded-full bg-secondary px-4 text-base text-secondary-foreground"
              >
                {suggestion}
              </button>
            ))}
          </div>
          <SmartTextarea
            label={t("onboarding:bear.coreDirective")}
            value={bear.coreDirective}
            onChange={(coreDirective) => setBear({ ...bear, coreDirective })}
            rows={5}
          />
          <Button
            type="button"
            variant="secondary"
            className="h-11 rounded-full"
            onClick={() => setBear({ ...bear, coreDirective: suggestedDirective })}
          >
            {t("onboarding:bear.adopt")}
          </Button>
          <SmartTextarea
            label={t("onboarding:bear.soul")}
            value={bear.soul}
            onChange={(soul) => setBear({ ...bear, soul })}
            rows={5}
          />
          <Button
            type="button"
            variant="secondary"
            className="h-11 rounded-full"
            onClick={() => setBear({ ...bear, soul: suggestedSoul })}
          >
            {t("onboarding:bear.adopt")}
          </Button>
          {!isBearNameValid(bear.name) || bear.coreDirective.trim().length < 10 ? (
            <p className="text-base text-destructive">{t("onboarding:bear.invalid")}</p>
          ) : null}
          <StepNav
            step={step}
            disabled={!isBearNameValid(bear.name) || bear.coreDirective.trim().length < 10}
            onContinue={() => save({ step, goTo: nextStep(step), bear })}
            onBack={back}
            onLater={() => advance(true)}
          />
        </InputCard>
      ) : null}

      {step === "rhythm" ? (
        <InputCard
          title={copy.title(t("onboarding:rhythm.title"))}
          lead={copy.lead(t("onboarding:rhythm.lead"))}
        >
          <SmartInput
            label={t("onboarding:rhythm.wakeUpTime")}
            value={rhythm.wakeUpTime}
            onChange={(wakeUpTime) => setRhythm({ ...rhythm, wakeUpTime })}
            placeholder="07:00"
          />
          <SmartInput
            label={t("onboarding:rhythm.timezone")}
            value={rhythm.timezone}
            onChange={(timezone) => setRhythm({ ...rhythm, timezone })}
          />
          <SmartInput
            label={t("onboarding:rhythm.language")}
            value={rhythm.systemOutputLanguage}
            onChange={(systemOutputLanguage) => setRhythm({ ...rhythm, systemOutputLanguage })}
          />
          <SmartInput
            label={t("onboarding:rhythm.region")}
            value={rhythm.regionCode}
            onChange={(regionCode) => setRhythm({ ...rhythm, regionCode })}
            autoCapitalize="characters"
          />
          <StepNav
            step={step}
            onContinue={async () => {
              await save({ step, goTo: nextStep(step), rhythm });
              // The chosen language applies to everything the bear writes —
              // switch the surface right away instead of on the next reload.
              const chosen = rhythm.systemOutputLanguage.startsWith("en") ? "en" : "de";
              if (!i18n.language?.startsWith(chosen)) await i18n.changeLanguage(chosen);
            }}
            onBack={back}
            onLater={() => advance(true)}
          />
        </InputCard>
      ) : null}

      {step === "family" ? (
        <InputCard
          title={copy.title(t("onboarding:family.title"))}
          lead={copy.lead(t("onboarding:family.lead"))}
        >
          <SmartInput
            label={t("onboarding:family.email")}
            value={inviteDraft.email}
            onChange={(email) => setInviteDraft({ ...inviteDraft, email })}
            inputMode="email"
            autoComplete="email"
          />
          <Button
            type="button"
            variant="secondary"
            className="h-11 rounded-full"
            onClick={() => {
              if (!inviteDraft.email.includes("@")) return;
              setInvites([...invites, { email: inviteDraft.email, role: inviteDraft.role }]);
              setInviteDraft({ email: "", role: "caregiver" });
            }}
          >
            {t("onboarding:family.add")}
          </Button>
          <ul className="grid gap-2">
            {invites.length === 0 && state.invites.length === 0 ? (
              <li className="text-base text-slate-700">{t("onboarding:family.empty")}</li>
            ) : null}
            {[...state.invites, ...invites].map((invite, index) => (
              <li
                key={`${invite.email}-${index}`}
                className="rounded-2xl bg-secondary px-4 py-3 text-base text-secondary-foreground"
              >
                {invite.email}
              </li>
            ))}
          </ul>
          <StepNav
            step={step}
            onContinue={() => save({ step, goTo: nextStep(step), invites })}
            onBack={back}
            onLater={() => advance(true)}
          />
        </InputCard>
      ) : null}

      {step === "kidview" ? (
        <InputCard
          title={copy.title(t("onboarding:kidview.title"))}
          lead={copy.lead(t("onboarding:kidview.lead"))}
        >
          {(["expanded", "compact"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setKidView(option)}
              aria-pressed={kidView === option}
              className={`rounded-2xl border-2 p-4 text-left ${
                kidView === option
                  ? "border-primary bg-secondary"
                  : "border-border bg-card"
              }`}
            >
              <span className="block text-base font-semibold text-slate-900">
                {t(`onboarding:kidview.${option}`)}
              </span>
              <span className="mt-1 block text-base leading-relaxed text-slate-700">
                {t(`onboarding:kidview.${option}Hint`)}
              </span>
            </button>
          ))}
          <StepNav
            step={step}
            onContinue={() =>
              save({ step, goTo: nextStep(step), kidViewRoutineDisplay: kidView })
            }
            onBack={back}
            onLater={() => advance(true)}
          />
        </InputCard>
      ) : null}

      {step === "done" ? (
        <InputCard
          title={copy.title(t("onboarding:done.title"))}
          lead={copy.lead(t("onboarding:done.lead"))}
        >
          <ul className="grid gap-2">
            <li className="text-base leading-relaxed text-slate-700">
              {t("onboarding:done.next1")}
            </li>
            <li className="text-base leading-relaxed text-slate-700">
              {t("onboarding:done.next2")}
            </li>
            <li className="text-base leading-relaxed text-slate-700">
              {t("onboarding:done.next3")}
            </li>
          </ul>
          <AsyncButton className="h-12 w-full rounded-full text-base" onClick={finish}>
            {t("onboarding:nav.finish")}
          </AsyncButton>
        </InputCard>
      ) : null}

      {error ? <p className="text-base text-destructive">{t("onboarding:shell.error")}</p> : null}

      <OnboardingFooter
        percent={state.progress.percent}
        current={state.progress.index + 1}
        total={state.progress.total}
        saving={saving}
        onSignOut={onSignOut}
        onContact={onContact}
      />

      <FounderFunnelBar
        slug={copy.slug}
        locale={copy.locale}
        exists={copy.exists}
        onExit={onExit}
      />
    </>
  );
}

function StepNav({
  step,
  disabled = false,
  onContinue,
  onBack,
  onLater,
}: {
  step: OnboardingStepId;
  disabled?: boolean;
  onContinue: () => Promise<unknown> | void;
  onBack: () => Promise<unknown> | void;
  onLater: () => Promise<unknown> | void;
}) {
  const { t } = useTranslation(["onboarding"]);
  // Reviewing copy must not require inventing a child: the founder can advance
  // through an empty screen. The server still validates every save.
  const { bypassValidation } = useFounderFunnel();
  return (
    <div className="grid gap-2">
      <AsyncButton
        className="h-12 w-full rounded-full text-base"
        disabled={disabled && !bypassValidation}
        onClick={async () => {
          await onContinue();
        }}
      >
        {t("onboarding:nav.continue")}
      </AsyncButton>
      <div className="flex gap-2">
        <AsyncButton
          variant="secondary"
          className="h-11 flex-1 rounded-full"
          onClick={async () => {
            await onBack();
          }}
        >
          {t("onboarding:nav.back")}
        </AsyncButton>
        {onboardingStep(step).optional ? (
          <AsyncButton
            variant="ghost"
            className="h-11 flex-1 rounded-full"
            onClick={async () => {
              await onLater();
            }}
          >
            {t("onboarding:nav.later")}
          </AsyncButton>
        ) : null}
      </div>
    </div>
  );
}
