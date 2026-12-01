/**
 * `<PremiumActionButton>` — every sky-blue AI action in the app.
 *
 * Two states, one component:
 *   - funded    → sky-blue CTA, label + fixed price ("Generieren (1 🐟)")
 *   - hibernating → grey "Bär schläft"
 *
 * CRITICAL UX: the hibernating state is *not* `disabled`. A tap must feel
 * like a shortcut to recharging, so the click is intercepted and the
 * Reward Center drawer opens instead of the action running.
 *
 * The decision itself lives in `@elija-os/core/wallet/premiumGate` so it
 * is unit-tested without React.
 */
import * as React from "react";
import { useTranslation } from "react-i18next";

import { AsyncButton, type AsyncButtonProps } from "@/components/ui/async-button";
import { useHibernationDrawer } from "@/components/wallet/HibernationDrawerProvider";
import { useWalletBalance } from "@/lib/wallet/useWalletBalance";
import { cn } from "@/lib/utils";
import { resolvePremiumAction, shouldInterceptClick } from "@elija-os/core/wallet/premiumGate";

export type PremiumActionButtonProps = Omit<AsyncButtonProps, "variant"> & {
  /** Pricing slug, e.g. "symbol_generation". */
  action: string;
  /** Hide the "(n 🐟)" price suffix when the surface already shows it. */
  hidePrice?: boolean;
  /** Variable price (e.g. chosen image model) instead of the table price. */
  priceFish?: number;
  /** Card-style finish for pricier choices: silver, gold or noble black. */
  tier?: "standard" | "silver" | "gold" | "black";
};

export function PremiumActionButton({
  action,
  hidePrice,
  priceFish,
  tier = "standard",
  className,
  children,
  onClick,
  ...props
}: PremiumActionButtonProps) {
  const { t } = useTranslation(["brainboard"]);
  const { data, refetch } = useWalletBalance();
  const { open } = useHibernationDrawer();

  const state = resolvePremiumAction({
    action,
    fishBalance: data?.fishBalance ?? 0,
    priceOverride: priceFish,
  });
  const asleep = shouldInterceptClick(state);

  const handleClick = async (event: React.MouseEvent<HTMLButtonElement>) => {
    if (asleep) {
      event.preventDefault();
      // Not disabled on purpose: the tap becomes the recharge shortcut.
      open(() => {
        refetch();
      });
      return;
    }
    await onClick?.(event);
  };

  return (
    <AsyncButton
      {...props}
      onClick={handleClick}
      className={cn(
        "rounded-full font-semibold transition-colors",
        asleep
          ? "bg-slate-100 text-slate-500 hover:bg-slate-200"
          : tier === "standard"
            ? "bg-sky-500 text-white hover:bg-sky-600"
            : `premium-tier premium-tier-${tier}`,
        className,
      )}
    >
      {asleep ? (
        t("brainboard:wallet.bearAsleepCta")
      ) : (
        <>
          {children}
          {!hidePrice && state.priceFish > 0 ? (
            <span className="premium-fish-pill ml-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-bold tabular-nums">
              {state.priceFish}
              <span aria-hidden>🐟</span>
            </span>
          ) : null}
        </>
      )}
    </AsyncButton>
  );
}
