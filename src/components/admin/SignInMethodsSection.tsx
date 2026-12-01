/**
 * SignInMethodsSection — account resilience for every authenticated role.
 *
 * A family that only ever signed in with Google is one Google outage (or one
 * lost Workspace account) away from losing their tenant; the mirror problem
 * exists for password-only accounts. This section lets ANY signed-in user add
 * the missing method to their own identity:
 *
 *   - Google-only  → "Add a password"  (`supabase.auth.updateUser`)
 *   - Password-only → "Link Google"    (`supabase.auth.linkIdentity`)
 *
 * Everything here is a browser Supabase Auth call scoped to the caller's own
 * user — no server fn, no RLS surface, no role escalation. Roles are therefore
 * untouched: a Member manages a Member's own login, a Super Admin their own.
 *
 * The last remaining identity can never be unlinked (that would lock the user
 * out), and the whole section is hidden inside the demo sandbox because the
 * sandbox identity is shared.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { AsyncButton } from "@/components/ui/async-button";
import { supabase } from "@/integrations/supabase/client";
import { mapAuthError } from "@/lib/auth/authErrorCopy";
import { isDemoSandboxFamily } from "@/lib/demo/sandboxPolicy";
import { useAdminFamilyId } from "@/lib/sync/useAdminFamilyId";
import { describeSignInMethods } from "@elija-os/core/auth/signInMethods";

const MIN_PASSWORD_LENGTH = 8;

type IdentityRow = { id: string; provider: string; email: string | null };

export function SignInMethodsSection() {
  const { t } = useTranslation(["settings", "auth"]);
  const { familyId } = useAdminFamilyId();
  // The sandbox tenant is ONE shared Supabase identity: letting a visitor set a
  // password or link their private Google account to it would hand them (and
  // every later visitor) the shared login. Read-only notice instead.
  const isSandbox = isDemoSandboxFamily(familyId);
  const [identities, setIdentities] = useState<IdentityRow[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [formError, setFormError] = useState("");

  const refresh = useCallback(async () => {
    setLoadFailed(false);
    const { data, error } = await supabase.auth.getUserIdentities();
    if (error || !data) {
      setLoadFailed(true);
      setIdentities([]);
      return;
    }
    setIdentities(
      data.identities.map((identity) => ({
        id: identity.identity_id ?? identity.id,
        provider: identity.provider,
        email: (identity.identity_data?.["email"] as string | undefined) ?? null,
      })),
    );
  }, []);

  useEffect(() => {
    if (isSandbox) return;
    void refresh();
  }, [refresh, isSandbox]);

  const methods = describeSignInMethods(identities);

  async function addPassword() {
    setFormError("");
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFormError(t("settings:signInMethods.errors.tooShort", { min: MIN_PASSWORD_LENGTH }));
      throw new Error("password-too-short");
    }
    if (password !== confirm) {
      setFormError(t("settings:signInMethods.errors.mismatch"));
      throw new Error("password-mismatch");
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setFormError(t(`auth:errors.${mapAuthError(error)}`));
      throw error;
    }
    setPassword("");
    setConfirm("");
    await refresh();
  }

  async function linkGoogle() {
    setFormError("");
    const { error } = await supabase.auth.linkIdentity({
      provider: "google",
      options: {
        // Public, same-origin return target: never a protected route, so the
        // redirect can never land before the session is written.
        redirectTo: `${window.location.origin}/login?next=${encodeURIComponent("/admin/settings")}`,
      },
    });
    if (error) {
      const message = error.message.toLowerCase();
      setFormError(
        message.includes("already") || message.includes("exists")
          ? t("settings:signInMethods.errors.alreadyLinked")
          : t("settings:signInMethods.errors.linkFailed"),
      );
      throw error;
    }
  }

  async function unlink(row: IdentityRow) {
    setFormError("");
    if (!methods.canUnlink) {
      setFormError(t("settings:signInMethods.errors.lastMethod"));
      throw new Error("last-method");
    }
    if (!window.confirm(t("settings:signInMethods.confirmUnlink"))) return;
    const { data } = await supabase.auth.getUserIdentities();
    const target = data?.identities.find(
      (identity) => (identity.identity_id ?? identity.id) === row.id,
    );
    if (!target) {
      await refresh();
      return;
    }
    const { error } = await supabase.auth.unlinkIdentity(target);
    if (error) {
      setFormError(t("settings:signInMethods.errors.unlinkFailed"));
      throw error;
    }
    toast.success(t("settings:signInMethods.unlinked"));
    await refresh();
  }

  if (isSandbox) {
    return (
      <p className="text-sm leading-5 text-muted-foreground">
        {t("settings:signInMethods.sandboxNotice")}
      </p>
    );
  }

  if (identities === null) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {t("settings:signInMethods.loading")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm leading-5 text-muted-foreground">{t("settings:signInMethods.intro")}</p>

      {loadFailed ? (
        <p className="text-sm text-destructive">{t("settings:signInMethods.errors.loadFailed")}</p>
      ) : null}

      <ul className="flex flex-col gap-2">
        {identities.map((row) => (
          <li
            key={row.id}
            className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-background px-4 py-3"
          >
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-medium text-foreground">
                {row.provider === "google"
                  ? t("settings:signInMethods.google")
                  : row.provider === "email"
                    ? t("settings:signInMethods.password")
                    : row.provider}
              </span>
              {row.email ? (
                <span className="truncate text-sm text-muted-foreground">{row.email}</span>
              ) : null}
            </span>
            {methods.canUnlink ? (
              <AsyncButton
                variant="ghost"
                size="sm"
                className="min-h-11 rounded-full text-sm text-muted-foreground hover:text-destructive"
                onClick={() => unlink(row)}
              >
                {t("settings:signInMethods.unlink")}
              </AsyncButton>
            ) : (
              <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t("settings:signInMethods.onlyMethod")}
              </span>
            )}
          </li>
        ))}
      </ul>

      {!methods.hasPassword ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-border glass-slate p-4">
          <p className="text-sm font-medium text-foreground">
            {t("settings:signInMethods.addPasswordTitle")}
          </p>
          <p className="text-sm leading-5 text-muted-foreground">
            {t("settings:signInMethods.addPasswordHint", { min: MIN_PASSWORD_LENGTH })}
          </p>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={t("settings:signInMethods.newPassword")}
              className="h-12 rounded-2xl border border-border bg-background px-4 text-base text-foreground outline-none focus:border-primary"
            />
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder={t("settings:signInMethods.confirmPassword")}
              className="h-12 rounded-2xl border border-border bg-background px-4 text-base text-foreground outline-none focus:border-primary"
            />
            <AsyncButton
              className="min-h-12 rounded-full px-6"
              onClick={addPassword}
              successToast={t("settings:signInMethods.passwordAdded")}
              errorToast={() => t("settings:signInMethods.errors.saveFailed")}
            >
              <KeyRound className="mr-2 h-4 w-4" />
              {t("settings:signInMethods.addPassword")}
            </AsyncButton>
          </div>
        </div>
      ) : null}

      {!methods.hasGoogle ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-border glass-slate p-4">
          <p className="text-sm font-medium text-foreground">
            {t("settings:signInMethods.linkGoogleTitle")}
          </p>
          <p className="text-sm leading-5 text-muted-foreground">
            {t("settings:signInMethods.linkGoogleHint")}
          </p>
          <AsyncButton
            variant="outline"
            className="min-h-12 self-start rounded-full px-6"
            onClick={linkGoogle}
            errorToast={() => t("settings:signInMethods.errors.linkFailed")}
          >
            {t("settings:signInMethods.linkGoogle")}
          </AsyncButton>
        </div>
      ) : null}

      {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
    </div>
  );
}
