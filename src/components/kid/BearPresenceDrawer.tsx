/** Pro setting: how the bear appears in Kid View while he speaks (family-wide). */
import { useTranslation } from "react-i18next";
import { Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";

import { LightDrawerShell } from "@/components/ui/light-drawer";
import { BearPresencePicker } from "@/components/kid/BearPresencePicker";
import type { BearPresenceMode } from "@elija-os/core/kid/bearPresence";

export function BearPresenceDrawer({ open, onOpenChange, mode, onChange }: { open: boolean; onOpenChange: (o: boolean) => void; mode: BearPresenceMode; onChange: (m: BearPresenceMode) => void | Promise<void> }) {
  const { t } = useTranslation(["live"]);
  return (
    <LightDrawerShell open={open} onOpenChange={onOpenChange} hue="blue" icon={ImageIcon} title={t("live:bearPresence.title")} description={t("live:bearPresence.subtitle")}>
      <div className="mx-auto w-full max-w-3xl px-4 pb-6 sm:px-6">
        <BearPresencePicker
          mode={mode}
          onChange={(m) => {
            void Promise.resolve(onChange(m)).catch((err) => toast.error(err instanceof Error ? err.message : t("live:bearPresence.failed")));
          }}
        />
      </div>
    </LightDrawerShell>
  );
}
