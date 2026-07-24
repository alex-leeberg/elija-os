/**
 * Persistent Fisch balance badge for the admin header.
 *
 * Deliberately minimal: a small pill showing the current 🐟 count that
 * links to the Wallet Top-Up drawer in Settings. Never renders a red /
 * error state — an empty wallet just shows "0 🐟" (Winterschlaf lives at
 * the module surface, not the header).
 */
import { Link } from "@tanstack/react-router";
import { Fish } from "lucide-react";

import { useWalletBalance } from "@/lib/wallet/useWalletBalance";
import { cn } from "@/lib/utils";

export function FishBalanceBadge({ className }: { className?: string }) {
  const { data } = useWalletBalance();
  const fish = data?.fishBalance ?? 0;
  const isEmpty = fish <= 0;
  return (
    <Link
      to="/admin/settings"
      className={cn(
        "shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-medium tabular-nums transition-colors",
        isEmpty
          ? "border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-100"
          : "border-border bg-card text-foreground hover:bg-muted/40",
        className,
      )}
      aria-label={`Fisch balance: ${fish}`}
      title={`${fish} 🐟`}
    >
      <Fish className="h-3.5 w-3.5 text-sky-500" aria-hidden />
      <span>{fish.toLocaleString()}</span>
    </Link>
  );
}
