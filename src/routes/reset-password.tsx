import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { mapAuthError } from "@/lib/auth/authErrorCopy";
import { PublicAuthHeader } from "@/components/auth/PublicAuthHeader";
import { StartupSplash } from "@/components/branding/StartupSplash";

const TITLE = "Reset your password — Elija OS";
const DESCRIPTION =
  "Set a new password for your Elija OS parent account and get straight back to your family's day.";

/**
 * Public recovery route — MUST stay outside any auth gate, otherwise the
 * Supabase recovery link bounces straight back to sign-in.
 */
export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "noindex" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESCRIPTION },
    ],
  }),
  component: ResetPasswordPage,
});

type Phase = "checking" | "ready" | "invalid" | "saving" | "done";

function ResetPasswordPage() {
  const { t } = useTranslation("auth");
  const [phase, setPhase] = useState<Phase>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");

  // Supabase parses the recovery hash on load and emits PASSWORD_RECOVERY /
  // sets a session. Either signal means the link is good.
  useEffect(() => {
    let mounted = true;
    const subscription = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "PASSWORD_RECOVERY" || session) setPhase("ready");
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setPhase((current) =>
        current === "checking" ? (data.session ? "ready" : "invalid") : current,
      );
    });
    return () => {
      mounted = false;
      subscription.data.subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === "saving") return;
    setError("");
    if (password.length < 8) {
      setError(t("errors.passwordShort"));
      return;
    }
    if (password !== confirm) {
      setError(t("reset.mismatch"));
      return;
    }
    setPhase("saving");
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setPhase("done");
      window.setTimeout(() => window.location.assign("/admin"), 900);
    } catch (err) {
      setError(t(`errors.${mapAuthError(err)}`));
      setPhase("ready");
    }
  }

  if (phase === "checking")
    return (
      <>
        <PublicAuthHeader />
        <StartupSplash variant="boot" status={t("verifying")} />
      </>
    );

  if (phase === "invalid") {
    return (
      <>
        <PublicAuthHeader />
        <StartupSplash status={t("reset.linkInvalid")} tone="error">
        <button
          type="button"
          onClick={() => window.location.assign("/admin")}
          className="inline-flex h-12 w-full items-center justify-center rounded-full border border-white/20 bg-white/5 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          {t("reset.requestNew")}
        </button>
        </StartupSplash>
      </>
    );
  }

  if (phase === "done")
    return (
      <>
        <PublicAuthHeader />
        <StartupSplash variant="boot" status={t("reset.success")} />
      </>
    );

  const saving = phase === "saving";

  return (
    <>
      <PublicAuthHeader />
      <StartupSplash status={t("reset.newTitle")} tone={error ? "error" : "info"}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <label className="flex flex-col gap-1 text-left">
          <span className="text-sm font-medium uppercase tracking-wide text-white/50">
            {t("reset.newPassword")}
          </span>
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("passwordPlaceholder")}
            disabled={saving}
            className="h-12 w-full rounded-2xl border border-white/15 bg-white/5 px-4 text-sm text-white placeholder:text-white/30 outline-none transition-colors focus:border-white/40 disabled:opacity-60"
          />
        </label>

        <label className="flex flex-col gap-1 text-left">
          <span className="text-sm font-medium uppercase tracking-wide text-white/50">
            {t("reset.confirmPassword")}
          </span>
          <input
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            disabled={saving}
            className="h-12 w-full rounded-2xl border border-white/15 bg-white/5 px-4 text-sm text-white placeholder:text-white/30 outline-none transition-colors focus:border-white/40 disabled:opacity-60"
          />
        </label>

        <button
          type="submit"
          disabled={saving}
          className="focus-ring inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-white/70 bg-transparent px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          <span>{saving ? t("reset.saving") : t("reset.save")}</span>
        </button>

        {error ? <p className="text-center text-sm font-medium text-rose-300">{error}</p> : null}
      </form>
      </StartupSplash>
    </>
  );
}
