/**
 * OnboardingChrome — the three fixed surfaces of the guided setup.
 *
 * Layout is deliberately identical on every step so the buyer never has to
 * re-orient: a brown bear box that explains WHY, a white card that takes the
 * input, and a separate footer card carrying progress, save state, sign-out and
 * the legal/contact links.
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { LegalFooterLinks } from "@/components/legal/LegalFooterLinks";
import { GlassPanel } from "@/components/ui/glass-panel";
import { Button } from "@/components/ui/button";

const ELIJA_LOGO_SRC = "/elija-logo.png";

export function BearBox({ children }: { children: ReactNode }) {
  const { t } = useTranslation(["onboarding"]);
  return (
    <GlassPanel
      tone="brownSolid"
      className="flex items-start gap-3 rounded-[26px] p-4 sm:p-5"
    >
      <span
        className="glass-chip flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 ring-1 ring-white/70"
        aria-hidden
      >
        <img src={ELIJA_LOGO_SRC} alt="" className="h-full w-full object-contain" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold uppercase tracking-wide text-slate-800">
          {t("onboarding:shell.brand")}
        </span>
        <span className="block text-base leading-relaxed text-slate-900">{children}</span>
      </span>
    </GlassPanel>
  );
}


export function InputCard({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-3xl bg-card p-5 text-card-foreground shadow-lg sm:p-6">
      <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
      {lead ? <p className="mt-2 text-base leading-relaxed text-slate-700">{lead}</p> : null}
      <div className="mt-5 grid gap-4">{children}</div>
    </section>
  );
}

export function OnboardingFooter({
  percent,
  current,
  total,
  saving,
  onSignOut,
  onContact,
}: {
  percent: number;
  current: number;
  total: number;
  saving: boolean;
  onSignOut: () => void;
  onContact: () => void;
}) {
  const { t } = useTranslation(["onboarding"]);
  return (
    <GlassPanel tone="slate" className="grid gap-3 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
          {t("onboarding:shell.stepLabel", { current, total })}
        </span>
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
          {saving ? t("onboarding:shell.saving") : t("onboarding:shell.saved")}
        </span>
      </div>

      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>

      <p className="text-base leading-relaxed text-slate-700">{t("onboarding:shell.resume")}</p>

      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            className="h-11 rounded-full px-5"
            onClick={onSignOut}
          >
            {t("onboarding:shell.logout")}
          </Button>
          <button
            type="button"
            onClick={onContact}
            className="min-h-11 px-1 text-sm font-semibold text-slate-700 no-underline transition-colors hover:text-foreground"
          >
            {t("onboarding:shell.contact")}
          </button>
        </div>
        {/* One shared footer row for legal, FAQ and the manifesto — same links,
            same Apple-style pipes, on every surface of the product. */}
        <LegalFooterLinks bleed variant="links" className="justify-start" />
      </div>
    </GlassPanel>
  );
}

