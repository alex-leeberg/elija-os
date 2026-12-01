import { useEffect, useState } from "react";
import { Check, HardHat, RotateCcw, Timer, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { useStreakProtection } from "@/hooks/useStreakProtection";
import { Button } from "@/components/ui/button";
import { AsyncButton } from "@/components/ui/async-button";
import { LightDrawerShell, LightDrawerCard } from "@/components/ui/light-drawer";
import { requestEnergyLedgerReload } from "@/lib/energy/ledgerChipStore";

/** Banner shows only while an incident exists; `bannerless` renders just the drawer (menu entry). */
export function StreakProtection({ onChanged, open: openProp, onOpenChange, bannerless = false }: { onChanged: () => Promise<void> | void; open?: boolean; onOpenChange?: (v: boolean) => void; bannerless?: boolean }) {
  const { t, i18n } = useTranslation("live");
  const protection = useStreakProtection();
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (v: boolean) => { onOpenChange?.(v); if (openProp === undefined) setOpenState(v); };
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  const incident = protection.state.incident;
  const items = incident?.items ?? [];
  const seconds = Math.max(0, Math.ceil(((protection.state.guardUntil ?? 0) - now) / 1000));
  const first = items[0];
  const elapsed = first && incident ? Math.round((incident.at - first.at) / 1000) : 0;
  const resolve = async (undo: boolean) => {
    await protection.resolve(undo);
    requestEnergyLedgerReload();
    await onChanged();
    setOpen(false);
  };
  if (!bannerless && !incident && !open) return null;
  return <>
    {incident && !bannerless ? (
      <div className="my-2 flex items-end gap-2 pl-1" role="status">
        <BearPersonaAvatar size={44} shape="circle" outlined className="mb-1 shrink-0" />
        <div className="bubble-bear-update relative min-w-0 flex-1 chat-bubble p-3">
          <p className="bubble-bear-update-meta flex min-w-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
            <span className="bubble-bear-update-chip inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5">
              <HardHat className="h-3.5 w-3.5" aria-hidden />
              {t("streak.title")}
            </span>
          </p>
          <p className="bubble-bear-update-title mt-1.5 text-base font-semibold leading-snug">
            {t("streak.banner", { count: items.length, seconds: elapsed })}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <AsyncButton type="button" className="bubble-bear-update-primary min-h-11 rounded-full px-5 text-base font-semibold" onClick={() => resolve(true)} errorToast={t("streak.failed")}>
              <RotateCcw className="h-4 w-4" aria-hidden />
              {t("streak.rewind")}
            </AsyncButton>
            <Button type="button" variant="ghost" className="bubble-bear-update-secondary min-h-11 rounded-full px-5 text-base font-semibold" onClick={() => setOpen(true)}>
              {t("streak.review")}
            </Button>
          </div>
        </div>
      </div>
    ) : null}
    <LightDrawerShell open={open} onOpenChange={setOpen} hue="amber" icon={HardHat} title={t("streak.title")} description={t(incident ? "streak.detected" : "streak.description")}>
      {incident ? <>
        <LightDrawerCard>
          <div className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground"><Timer className="h-5 w-5" />{t(seconds > 0 ? "streak.remaining" : "streak.expired", { seconds })}</div>
          <ol className="space-y-3">{items.map((item, index) => <li key={item.id} className="flex items-start gap-3 text-base text-foreground">
            <span className="shrink-0 font-semibold">{index + 1}.</span><span className="min-w-0 flex-1 break-words">{item.label}</span>
            <time className="shrink-0 text-sm text-muted-foreground">{new Date(item.at).toLocaleTimeString(i18n.language === "de" ? "de-DE" : "en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time>
          </li>)}</ol>
        </LightDrawerCard>
        <p className="text-base text-foreground">{t("streak.restoreHint")}</p>
        <AsyncButton className="min-h-12 w-full whitespace-normal" onClick={() => resolve(true)} errorToast={t("streak.failed")}><RotateCcw className="h-5 w-5 shrink-0" />{t("streak.restore", { count: items.length })}</AsyncButton>
        <AsyncButton variant="outline" className="min-h-12 w-full whitespace-normal" onClick={() => resolve(false)} errorToast={t("streak.failed")}><Check className="h-5 w-5 shrink-0" />{t("streak.keep")}</AsyncButton>
      </> : null}
      <LightDrawerCard>
        <div className="flex items-center gap-3"><ShieldCheck className="h-6 w-6 shrink-0 text-foreground" /><span className="flex-1 text-base font-semibold text-foreground">{t("streak.enabled")}</span>
          <AsyncButton variant="outline" role="switch" aria-checked={protection.enabled} aria-label={t("streak.enabled")} disabled={!protection.ready} className="min-h-11 min-w-16" onClick={() => protection.setEnabled(!protection.enabled)} errorToast={t("streak.failed")}>{t(protection.enabled ? "streak.on" : "streak.off")}</AsyncButton>
        </div>
        <p className="mt-3 text-base leading-relaxed text-foreground">{t("streak.rule")}</p>
      </LightDrawerCard>
    </LightDrawerShell>
  </>;
}