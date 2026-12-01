/** VoiceRulesDrawer — plain-language rules for talker, bear, parent audio and devices. Read-only. */
import { BookOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { layerClass } from "@elija-os/core/ui/layers";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";

const RULES = ["order", "R1", "R2", "R3", "R4", "devices", "skipped", "flags"] as const;

export function VoiceRulesDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation(["live"]);
  return (
    <Drawer open={open} onOpenChange={onOpenChange} nested>
      <DrawerContent surface="ink" overlayClassName={layerClass("talkHistory", "overlay")} className={`${layerClass("talkHistory", "content")} max-h-[88dvh] border-transparent md:mx-auto md:max-w-3xl`}>
        <DrawerHeader className="px-5 pb-4 pt-2 text-left">
          <DrawerTitle className="flex items-center gap-3 text-lg font-semibold text-foreground">
            <span className="talk-action flex h-11 w-11 shrink-0 items-center justify-center rounded-full"><BookOpen className="h-5 w-5 text-foreground" aria-hidden /></span>
            {t("live:voiceRules.title")}
          </DrawerTitle>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("live:voiceRules.intro")}</p>
        </DrawerHeader>
        <ol className="space-y-3 overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {RULES.map((k) => (
            <li key={k} className="rounded-2xl border border-border bg-app-control p-4">
              <p className="text-base font-semibold text-foreground">{t(`live:voiceRules.${k}.title`)}</p>
              <p className="mt-1 text-base leading-relaxed text-foreground">{t(`live:voiceRules.${k}.body`)}</p>
            </li>
          ))}
        </ol>
      </DrawerContent>
    </Drawer>
  );
}
