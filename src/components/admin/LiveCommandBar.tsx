import { isExperienceEmbed } from "@/lib/demo/experienceEmbed";
import { Baby, ChevronUp, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";

import { LiveEnergyCard } from "@/components/energy/LiveEnergyCard";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { useEnergyLedger } from "@/lib/energy/useEnergyLedger";
import { useKidMessages } from "@/lib/kid/useKidMessages";
import { cn } from "@/lib/utils";
import { useDemoMode } from "@/lib/demo/demoMode";
import { washClassForDelta } from "@elija-os/core/energy/energyColor";
import { childFirstName, childNamePossessive } from "@elija-os/core/tenant/childName";

export function LiveCommandBar({
  familyId,
  planDate,
  dateLabel,
  collapsed,
  onToggleToolbox,
  onSwitchToKid,
  actions,
}: {
  familyId: string | null;
  planDate: string;
  dateLabel: string;
  collapsed: boolean;
  onToggleToolbox: () => void;
  onSwitchToKid: () => void;
  actions: ReactNode;
}) {
  const { t, i18n } = useTranslation(["live", "planner"]);
  const [energyOpen, setEnergyOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const isDemo = useDemoMode();
  const [experienceEmbed] = useState(isExperienceEmbed);
  const { childPhotoUrl, childName } = useKidMessages(familyId);
  const { charge, forecast, previewLabel, previewDelta, previewPhase } = useEnergyLedger(planDate);
  const previewing = previewLabel != null && forecast != null;
  const value = previewing ? forecast : charge;
  const filled = Math.max(0, Math.min(6, Math.ceil(value / (100 / 6))));
  const energyLabel = previewing
    ? t("live:commandBar.energyPreview", { value, label: previewLabel })
    : t("live:commandBar.energyCurrent", { value });
  const trimmedName = childName?.trim() || null;
  const kidFirst = trimmedName ? childFirstName(trimmedName) : null;
  const kidLabel = kidFirst
    ? t("live:commandBar.kidViewNamed", {
        name: kidFirst,
        namePossessive: childNamePossessive(kidFirst, i18n.resolvedLanguage ?? "de"),
      })
    : t("live:commandBar.kidView");
  const kidShort = kidFirst ?? t("live:commandBar.kidViewShort");
  const kidShortLong = kidShort.length > 6;
  const phaseLabel = t(`live:commandBar.phase.${previewPhase}`);

  return (
    <div data-energy-prediction-boundary="" className="live-command-bar ink-tokens grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-1 px-1 py-1 sm:gap-2 md:flex md:gap-3">
      <Button
        type="button"
        size="icon"
        onClick={onToggleToolbox}
        aria-expanded={!collapsed}
        aria-controls="planner-toolbox-body"
        aria-label={collapsed ? t("planner:toolbox.expand") : t("planner:toolbox.collapse")}
        variant="ghost"
        className="live-command-control h-11 w-11 shrink-0 gap-2 rounded-full border px-0 shadow-none md:w-auto md:px-4"
      >
        {collapsed ? <Plus className="h-5 w-5" aria-hidden /> : <ChevronUp className="h-5 w-5" aria-hidden />}
        <span className="hidden text-sm font-semibold md:inline">{t("live:commandBar.addActivity")}</span>
      </Button>

      <div className="min-w-0 flex-1 pl-0.5">
        <div className="relative h-5 overflow-hidden" aria-live="polite" aria-atomic="true">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.p
              key={previewPhase}
              initial={reduceMotion ? false : { y: 6, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { y: -6, opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
              className={cn(
                "absolute inset-x-0 truncate text-base font-bold leading-tight",
                previewPhase === "now" ? "text-primary" : "text-muted-foreground",
              )}
            >
              {phaseLabel}
            </motion.p>
          </AnimatePresence>
        </div>
        <p className="truncate text-sm font-semibold leading-tight text-muted-foreground">{dateLabel}</p>
      </div>

      {experienceEmbed ? <span aria-hidden /> : <Button
        type="button"
        size="icon"
        variant="ghost"
        onClick={onSwitchToKid}
        aria-label={kidLabel}
        title={kidLabel}
        className={cn(
          "live-command-control live-kid-switch relative h-11 w-auto shrink-0 gap-0.5 rounded-full border py-0 pl-1 pr-0.5 ring-0 md:gap-2 md:pl-4 md:pr-0.5",
          isDemo && "live-kid-beacon",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "max-h-10 w-3 overflow-hidden whitespace-nowrap rotate-180 text-center font-bold uppercase leading-none tracking-wider text-foreground [writing-mode:vertical-rl] md:hidden",
            kidShortLong && "live-kid-switch-fade",
          )}
          style={{ fontSize: "0.4375rem" }}
        >
          {kidShort}
        </span>
        <span className="hidden text-sm font-semibold md:inline">{kidLabel}</span>
        {childPhotoUrl ? (
          <img src={childPhotoUrl} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center">
            <Baby className="h-5 w-5 text-foreground" aria-hidden />
          </span>
        )}
      </Button>}

      <div className="live-command-control-group flex shrink-0 items-center rounded-2xl border p-0.5">
        <Drawer open={energyOpen} onOpenChange={setEnergyOpen}>
          <DrawerTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              aria-label={energyLabel}
              title={energyLabel}
              // Milky glass that takes the tint of the card being scrolled over.
              data-energy-tone={
                previewing && previewDelta != null && previewDelta > 0
                  ? "charge"
                  : previewing && previewDelta != null && previewDelta < 0
                    ? "drain"
                    : "neutral"
              }
              className="live-command-energy h-11 shrink-0 gap-1.5 rounded-xl px-2"
            >
              <span className="flex items-end gap-0.5 live-energy-bars" aria-hidden>
                {Array.from({ length: 6 }, (_, index) => (
                  <span
                    key={index}
                    className={cn(
                      "h-4 w-1 rounded-sm transition-colors duration-300",
                      index < filled
                        ? value < 34
                          ? "bg-energy-low"
                          : "bg-energy-full"
                        : "bg-foreground/25",
                    )}
                  />
                ))}
              </span>
              <span className="hidden text-sm font-semibold lg:inline">{t("live:commandBar.energy")}</span>
              <span className={cn("inline-flex w-[2.6em] shrink-0 items-baseline justify-center overflow-hidden whitespace-nowrap tabular-nums text-sm font-bold", previewing && previewDelta != null && previewDelta < 0 ? "text-energy-low" : previewing && previewDelta != null && previewDelta > 0 ? "text-energy-full" : "text-foreground")}>
                <span className={cn(value >= 100 && "tracking-[-0.06em]")}>{value}</span>
                <span className={cn("font-semibold", value >= 100 ? "text-[0.7em]" : "ml-0.5")}>%</span>
              </span>
            </Button>
          </DrawerTrigger>
          <DrawerContent surface="ink" className="h-[92dvh] max-h-[92dvh] border-transparent md:mx-auto md:max-w-3xl">
            <DrawerHeader className="sr-only">
              <DrawerTitle>{t("live:commandBar.energyDetails", { childName })}</DrawerTitle>
            </DrawerHeader>
            <div className="overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-5">
              <LiveEnergyCard familyId={familyId} planDate={planDate} embedded onClose={() => setEnergyOpen(false)} />
            </div>
          </DrawerContent>
        </Drawer>

        <div className="live-command-actions shrink-0">{actions}</div>
      </div>
    </div>
  );
}