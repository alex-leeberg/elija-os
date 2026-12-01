/**
 * BetaBadge + BetaInfoDrawer — one reusable way to mark a feature as beta.
 * The badge is a button; tapping it opens a light violet drawer above the
 * current drawer explaining beta, with a feedback door to the contact form.
 */
import { useState } from "react";
import { FlaskConical, Info, MessageCircleHeart } from "lucide-react";
import { useTranslation } from "react-i18next";

import { LightDrawerCard, LightDrawerShell } from "@/components/ui/light-drawer";
import { ContactDrawer } from "@/components/support/ContactDrawer";
import { cn } from "@/lib/utils";

export function BetaBadge({ className, nested = true }: { className?: string; nested?: boolean }) {
  const { t } = useTranslation(["settings"]);
  const [open, setOpen] = useState(false);
  return (
    <>
      <span
        role="button"
        tabIndex={0}
        aria-label={t("settings:beta.info")}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            setOpen(true);
          }
        }}
        className={cn(
          "beta-badge focus-ring inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold uppercase tracking-wider",
          className,
        )}
      >
        {t("settings:beta.label")}
        <Info className="h-3.5 w-3.5" aria-hidden />
      </span>
      <BetaInfoDrawer open={open} onOpenChange={setOpen} nested={nested} />
    </>
  );
}

export function BetaInfoDrawer({
  open,
  onOpenChange,
  nested = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nested?: boolean;
}) {
  const { t } = useTranslation(["settings"]);
  const [contactOpen, setContactOpen] = useState(false);
  return (
    <>
      <LightDrawerShell
        open={open}
        onOpenChange={onOpenChange}
        nested={nested}
        hue="violet"
        icon={FlaskConical}
        title={t("settings:beta.title")}
        description={t("settings:beta.kicker")}
      >
        <LightDrawerCard>
          <p className="beta-hero-word text-5xl font-black tracking-tight">{t("settings:beta.label")}</p>
          <p className="mt-3 text-lg leading-relaxed text-slate-800">{t("settings:beta.intro")}</p>
        </LightDrawerCard>
        <LightDrawerCard eyebrow={t("settings:beta.meaningTitle")}>
          <p className="text-lg leading-relaxed text-slate-800">{t("settings:beta.meaningBody")}</p>
        </LightDrawerCard>
        <LightDrawerCard eyebrow={t("settings:beta.feedbackTitle")}>
          <p className="text-lg leading-relaxed text-slate-800">{t("settings:beta.feedbackBody")}</p>
          <button
            type="button"
            onClick={() => setContactOpen(true)}
            className="focus-ring mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-slate-900 px-5 text-base font-semibold text-slate-50"
          >
            <MessageCircleHeart className="h-5 w-5" aria-hidden />
            {t("settings:beta.feedbackCta")}
          </button>
          <p className="mt-4 text-base text-slate-700">{t("settings:beta.thanks")}</p>
        </LightDrawerCard>
      </LightDrawerShell>
      <ContactDrawer open={contactOpen} onOpenChange={setContactOpen} overlayClassName="z-[190]" contentClassName="z-[195]" />
    </>
  );
}
