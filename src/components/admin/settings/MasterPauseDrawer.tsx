/**
 * MasterPauseDrawer — opened from the Settings hub. Lets the super-admin
 * pause the entire AI system for a fixed window (1h, 24h, 7d, 14d, 30d)
 * or indefinitely ("Kill-Switch" / "Bis auf weiteres pausieren"). When the
 * system is already paused, the top action becomes "Resume now".
 *
 * Uses the existing `setAiPausedUntilFn` server function. Indefinite =
 * pausedUntil = 2999-12-31 (treated as forever).
 */
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { Moon, Sunrise } from "lucide-react";
import { toast } from "sonner";

import { AsyncButton } from "@/components/ui/async-button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { PrivacyShieldSummary } from "@/components/privacy/PrivacyShield";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { setAiPausedUntilFn } from "@/server/brainBoard.functions";

const INDEFINITE_ISO = "2999-12-31T00:00:00.000Z";

const PAUSE_OPTIONS = [
  { hours: 1, key: "1h" as const },
  { hours: 24, key: "24h" as const },
  { hours: 24 * 7, key: "7d" as const },
  { hours: 24 * 14, key: "14d" as const },
  { hours: 24 * 30, key: "30d" as const },
];

export function MasterPauseDrawer({
  open,
  onOpenChange,
  pausedUntil,
  fishBalance,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  pausedUntil: string | null;
  fishBalance?: number;
  onChanged?: () => void;
}) {
  const { t } = useTranslation(["brainboard"]);
  const setPaused = useServerFn(setAiPausedUntilFn);
  const isPaused = !!pausedUntil && new Date(pausedUntil).getTime() > Date.now();

  async function setUntil(iso: string | null) {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      await setPaused({ data: { accessToken, pausedUntil: iso } });
      toast.success(iso === null ? t("brainboard:toast.resumed") : t("brainboard:toast.paused"));
      onChanged?.();
      onOpenChange(false);
    } catch (err) {
      console.error("[MasterPauseDrawer] save failed", err);
      toast.error(t("brainboard:toast.saveFailed"));
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[90vh]">
        <DrawerHeader className="rounded-t-[10px] bg-gradient-to-br from-slate-100 to-indigo-100 text-left">
          <DrawerTitle>{t("brainboard:pause.title")}</DrawerTitle>
          <DrawerDescription>{t("brainboard:pause.description")}</DrawerDescription>
          {typeof fishBalance === "number" ? (
            <div
              className={cn(
                "mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium",
                isPaused ? "bg-slate-500/10 text-slate-600" : "bg-sky-500/10 text-sky-700",
              )}
            >
              {isPaused ? <Moon className="h-4 w-4" aria-hidden /> : <span aria-hidden>🐟</span>}
              {isPaused
                ? t("brainboard:pause.noBurn")
                : t("brainboard:wallet.balanceInline", {
                    fish: fishBalance.toLocaleString(),
                  })}
            </div>
          ) : null}
          <div className="mt-2">
            <PrivacyShieldSummary />
          </div>
        </DrawerHeader>

        <div className="grid gap-2 px-4 pb-2">
          {isPaused && (
            <AsyncButton variant="default" className="h-12" onClick={() => setUntil(null)}>
              <Sunrise className="mr-2 h-4 w-4" aria-hidden />
              {t("brainboard:pause.resume")}
            </AsyncButton>
          )}
          {PAUSE_OPTIONS.map((opt) => (
            <AsyncButton
              key={opt.key}
              variant="secondary"
              className="h-12 justify-start text-base"
              onClick={() => setUntil(new Date(Date.now() + opt.hours * 3_600_000).toISOString())}
            >
              <Moon className="mr-2 h-4 w-4" aria-hidden />
              {t(`brainboard:pause.option.${opt.key}`)}
            </AsyncButton>
          ))}
        </div>

        <DrawerFooter>
          {/* Deliberately not destructive-red: hibernation is a calm,
              reversible state, not a dangerous one. */}
          <AsyncButton
            variant="secondary"
            className="h-12 bg-slate-800 text-slate-50 hover:bg-slate-900"
            onClick={() => setUntil(INDEFINITE_ISO)}
          >
            <Moon className="mr-2 h-4 w-4" aria-hidden />
            {t("brainboard:pause.indefinite")}
          </AsyncButton>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
