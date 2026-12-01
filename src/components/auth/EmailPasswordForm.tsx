import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, Loader2 } from "lucide-react";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { mapAuthError, suggestsSignIn } from "@/lib/auth/authErrorCopy";

export type EmailAuthMode = "signin" | "signup";

const EmailSchema = z.string().trim().min(1, "emailRequired").email("emailInvalid");

type EmailPasswordFormProps = {
  mode: EmailAuthMode;
  onModeChange: (mode: EmailAuthMode) => void;
  /** Called after a session exists so the gate can re-verify / route. */
  onAuthenticated: () => void;
};

/**
 * Email + password sign-in / sign-up for the parent auth gate.
 *
 * Stays on the page (no navigation), so the conversion intent in the URL
 * (`?intent=signup&next=pricing`) survives untouched and the admin shell can
 * pick it up once the session resolves.
 */
export function EmailPasswordForm({ mode, onModeChange, onAuthenticated }: EmailPasswordFormProps) {
  const { t } = useTranslation("auth");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string>("");
  const [offerSignIn, setOfferSignIn] = useState(false);
  // Forgot-password lives inline so the conversion intent in the URL survives.
  const [resetPanel, setResetPanel] = useState<null | "form" | "sent">(null);

  const isSignup = mode === "signup";

  async function handleSendReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFormError("");
    const parsedEmail = EmailSchema.safeParse(email);
    if (!parsedEmail.success) {
      setFieldError({ email: t(`errors.${parsedEmail.error.issues[0]!.message}`) });
      return;
    }
    setFieldError({});
    setPending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      // Never disclose whether the address exists.
      setResetPanel("sent");
    } catch (err) {
      setFormError(t(`errors.${mapAuthError(err)}`));
    } finally {
      setPending(false);
    }
  }

  if (resetPanel) {
    return (
      <form onSubmit={handleSendReset} className="flex flex-col gap-3" noValidate>
        <p className="text-center text-base leading-relaxed text-white/80">
          {resetPanel === "sent" ? t("reset.sent") : t("reset.intro")}
        </p>

        {resetPanel === "form" ? (
          <>
            <label className="flex flex-col gap-1 text-left">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/70">
                {t("emailLabel")}
              </span>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t("emailPlaceholder")}
                disabled={pending}
                aria-invalid={Boolean(fieldError.email)}
                className="focus-ring h-14 w-full rounded-2xl border border-white/20 bg-white/10 px-4 text-base text-white placeholder:text-white/50 outline-none transition-colors focus:border-white/50 disabled:opacity-60"
              />
              {fieldError.email ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
                  {fieldError.email}
                </span>
              ) : null}
            </label>

            <button
              type="submit"
              disabled={pending}
              className="focus-ring inline-flex h-14 w-full items-center justify-center gap-2 rounded-full border border-white/70 bg-transparent px-5 text-base font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-60"
            >
              {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
              <span>{pending ? t("reset.sending") : t("reset.send")}</span>
            </button>
          </>
        ) : null}

        {formError ? (
          <p role="alert" className="flex items-center justify-center gap-2 text-base font-medium text-rose-200">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden />
          <span>{formError}</span>
        </p>
        ) : null}

        <button
          type="button"
          onClick={() => {
            setResetPanel(null);
            setFormError("");
            setFieldError({});
          }}
          className="focus-ring inline-flex min-h-11 items-center justify-center rounded-full text-base font-medium text-white/80 transition-colors hover:text-white"
        >
          {t("reset.back")}
        </button>
      </form>
    );
  }


  function validate(): boolean {
    const next: { email?: string; password?: string } = {};
    const parsedEmail = EmailSchema.safeParse(email);
    if (!parsedEmail.success) next.email = t(`errors.${parsedEmail.error.issues[0]!.message}`);
    if (!password) next.password = t("errors.passwordRequired");
    else if (isSignup && password.length < 8) next.password = t("errors.passwordShort");
    setFieldError(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFormError("");
    setOfferSignIn(false);
    if (!validate()) return;

    setPending(true);
    try {
      const credentials = { email: email.trim(), password };
      const { data, error } = isSignup
        ? await supabase.auth.signUp(credentials)
        : await supabase.auth.signInWithPassword(credentials);
      if (error) throw error;
      if (!data.session) {
        // Auto-confirm is on, so a missing session means the email already
        // exists (Supabase returns an obfuscated user without a session).
        setFormError(t("errors.alreadyRegistered"));
        setOfferSignIn(true);
        return;
      }
      onAuthenticated();
    } catch (err) {
      const key = mapAuthError(err);
      setFormError(t(`errors.${key}`));
      setOfferSignIn(suggestsSignIn(key));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
      <label className="flex flex-col gap-1 text-left">
        <span className="text-xs font-semibold uppercase tracking-wider text-white/70">
          {t("emailLabel")}
        </span>
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t("emailPlaceholder")}
          disabled={pending}
          aria-invalid={Boolean(fieldError.email)}
          className="focus-ring h-14 w-full rounded-2xl border border-white/20 bg-white/10 px-4 text-base text-white placeholder:text-white/50 outline-none transition-colors focus:border-white/50 disabled:opacity-60"
        />
        {fieldError.email ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
                  {fieldError.email}
                </span>
        ) : null}
      </label>

      <label className="flex flex-col gap-1 text-left">
        <span className="text-xs font-semibold uppercase tracking-wider text-white/70">
          {t("passwordLabel")}
        </span>
        <input
          type="password"
          autoComplete={isSignup ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={isSignup ? t("passwordPlaceholder") : undefined}
          disabled={pending}
          aria-invalid={Boolean(fieldError.password)}
          className="focus-ring h-14 w-full rounded-2xl border border-white/20 bg-white/10 px-4 text-base text-white placeholder:text-white/50 outline-none transition-colors focus:border-white/50 disabled:opacity-60"
        />
        {fieldError.password ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
            {fieldError.password}
          </span>
        ) : null}
      </label>

      <button
        type="submit"
        disabled={pending}
        className="focus-ring inline-flex h-14 w-full items-center justify-center gap-2 rounded-full border border-white/70 bg-transparent px-5 text-base font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
        <span>
          {pending
            ? isSignup
              ? t("creating")
              : t("signingIn")
            : isSignup
              ? t("createAccount")
              : t("signIn")}
        </span>
      </button>

      {formError ? (
        <p role="alert" className="flex items-center justify-center gap-2 text-base font-medium text-rose-200">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden />
          <span>{formError}</span>
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => {
          onModeChange(isSignup && offerSignIn ? "signin" : isSignup ? "signin" : "signup");
          setFormError("");
          setFieldError({});
          setOfferSignIn(false);
        }}
        className="focus-ring inline-flex min-h-11 items-center justify-center rounded-full text-base font-medium text-white/80 transition-colors hover:text-white"
      >
        {isSignup ? t("toSignIn") : t("toSignUp")}
      </button>

      {!isSignup ? (
        <button
          type="button"
          onClick={() => {
            setResetPanel("form");
            setFormError("");
            setFieldError({});
          }}
          className="focus-ring inline-flex min-h-11 items-center justify-center rounded-full text-sm font-medium text-white/70 transition-colors hover:text-white"
        >
          {t("forgot")}
        </button>
      ) : null}
    </form>
  );
}
