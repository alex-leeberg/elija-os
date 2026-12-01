/**
 * LocaleDrawer — the language switcher as a drawer, openable from anywhere.
 *
 * Uses the same light settings shell as every other settings drawer (teal hue,
 * globe chip, gradient header) so the switcher never looks hand-made. It opens
 * in place, above every other surface.
 */
import { Globe } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";
import { LocaleToggleSection } from "@/components/admin/LocaleToggleSection";
import type { SupportedLocale } from "@/i18n";

export function LocaleDrawer({
  open,
  onOpenChange,
  onSelected,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  /** Forwarded to the switcher: public surfaces reload with `?lang=`. */
  onSelected?: (locale: SupportedLocale) => void;
}) {
  const { t } = useTranslation(["common"]);
  return (
    <AdminConfigDrawer
      open={open}
      onOpenChange={onOpenChange}
      hue="teal"
      icon={Globe}
      title={t("common:language")}
      description={t("common:languageDrawerHint")}
      overlayClassName="z-[185]"
      contentClassName="z-[190]"
    >
      <LocaleToggleSection onSelected={onSelected} />
    </AdminConfigDrawer>
  );
}
