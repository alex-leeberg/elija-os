/**
 * Persistent Fisch status pill for the admin header.
 *
 * Mobile de-cluttering: the pill is a fixed-size icon-only button — no
 * numbers in the nav bar. The exact balance lives inside the Reward
 * Center drawer (and in the accessible label).
 *   - balance > 0 → 🐟 icon
 *   - balance = 0 → Elija logo (Winterschlaf: the bear is asleep)
 */
import { Fish } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useHibernationDrawer } from "@/components/wallet/HibernationDrawerProvider";
import { useWalletBalance } from "@/lib/wallet/useWalletBalance";
import { cn } from "@/lib/utils";
import { BearBrandMark } from "@/components/branding/BearBrandMark";
import { Button } from "@/components/ui/button";

export function FishBalanceBadge({ className }: { className?: string }) {
  const { t } = useTranslation(["common"]);
  const { data, refetch } = useWalletBalance();
  const { open, isOpen } = useHibernationDrawer();
  const fish = data?.fishBalance ?? 0;
  const isEmpty = fish <= 0;

  const label = isEmpty
    ? t("common:wallet.badgeAriaEmpty")
    : t("common:wallet.badgeAria", { fish: fish.toLocaleString() });

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={() => open(() => refetch())}
      className={cn(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-0 bg-transparent p-0 text-sm leading-none text-bright-foreground shadow-none transition-colors",
        isOpen && "is-active",
        className,
      )}
      aria-pressed={isOpen}
      aria-label={label}
      title={label}
    >
      {isEmpty ? (
        <BearBrandMark size={24} shape="circle" />
      ) : (
        <Fish className="h-4 w-4 text-current" aria-hidden />
      )}
    </Button>
  );
}
