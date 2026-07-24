/**
 * Wallet Top-Up Drawer — "Fisch einwerfen".
 *
 * Placeholder for the real Stripe checkout (which will be imported later
 * via cross-project knowledge transfer from Monk Mode OS / Try Again AI).
 * For now this shows:
 *   - Current 🐟 balance
 *   - A "Coming soon — Stripe top-up" notice
 *   - A super-admin-only Dev-Grant input (any amount, for dogfooding the
 *     empty-wallet gate)
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { Fish, Sparkles } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { grantDevFishFn } from "@/server/wallet.functions";

export function WalletTopUpDrawer({
  open,
  onOpenChange,
  fishBalance,
  isSuperAdmin,
  onGranted,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  fishBalance: number;
  isSuperAdmin: boolean;
  onGranted?: () => void;
}) {
  const { t } = useTranslation(["brainboard"]);
  const grant = useServerFn(grantDevFishFn);
  const [amount, setAmount] = useState<string>("500");

  async function handleGrant() {
    const n = parseInt(amount, 10);
    if (!Number.isFinite(n) || n < 1) {
      toast.error(t("brainboard:wallet.invalidAmount"));
      return;
    }
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return;
    try {
      const res = await grant({ data: { accessToken, fish: n } });
      toast.success(
        t("brainboard:wallet.granted", { fish: n, balance: res.fishBalance }),
      );
      onGranted?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("brainboard:wallet.grantFailed"),
      );
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[90vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="flex items-center gap-2">
            <Fish className="h-5 w-5 text-sky-500" aria-hidden />
            {t("brainboard:wallet.title")}
          </DrawerTitle>
          <DrawerDescription>
            {t("brainboard:wallet.description")}
          </DrawerDescription>
        </DrawerHeader>

        <div className="grid gap-4 px-4 pb-4">
          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("brainboard:wallet.balanceLabel")}
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-bold tabular-nums">
                {fishBalance.toLocaleString()}
              </span>
              <span className="text-lg">🐟</span>
            </div>
          </div>

          <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <Sparkles className="h-4 w-4" aria-hidden />
              {t("brainboard:wallet.comingSoonTitle")}
            </div>
            <p className="mt-1">{t("brainboard:wallet.comingSoonBody")}</p>
          </div>

          {isSuperAdmin ? (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4">
              <Label
                htmlFor="dev-grant-amount"
                className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300"
              >
                {t("brainboard:wallet.devGrantLabel")}
              </Label>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("brainboard:wallet.devGrantHelp")}
              </p>
              <div className="mt-3 flex items-center gap-2">
                <Input
                  id="dev-grant-amount"
                  type="number"
                  min={1}
                  max={1000000}
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-11 flex-1"
                />
                <span className="text-lg" aria-hidden>
                  🐟
                </span>
              </div>
              <AsyncButton
                variant="secondary"
                className="mt-3 h-11 w-full"
                onClick={handleGrant}
              >
                {t("brainboard:wallet.devGrantCta")}
              </AsyncButton>
            </div>
          ) : null}
        </div>

        <DrawerFooter />
      </DrawerContent>
    </Drawer>
  );
}
