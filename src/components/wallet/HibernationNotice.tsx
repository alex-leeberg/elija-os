/**
 * HibernationNotice — the unified "empty wallet" fallback UX.
 *
 * Rule (trauma-informed design): the AI never "fails". When the wallet
 * is empty, every user-facing surface renders this notice instead of a
 * red error. The Bear goes into Winterschlaf — the user can wake it
 * back up by inserting a single Fisch.
 *
 * Pair this with `useHibernationGuard()` for the wire-level detection
 * and with `useBearPersona()` to source the customizable name so the
 * mandatory DE copy ("[Name des Bären] macht gerade Winterschlaf …")
 * always reads correctly.
 *
 * A default "Insert Fish" CTA is rendered via the shared
 * `HibernationDrawerProvider`. Consumers may override it with the
 * `action` slot when they want a different affordance.
 */
import { useTranslation } from "react-i18next";
import { Fish, Moon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useBearPersona } from "@/lib/persona/useBearPersona";
import { useHibernationDrawer } from "@/components/wallet/HibernationDrawerProvider";
import { cn } from "@/lib/utils";

export function HibernationNotice({
  bearName,
  className,
  action,
  onWake,
}: {
  /** Override the family-configured bear name. */
  bearName?: string | null;
  className?: string;
  /** Optional CTA slot; falls back to the default "Insert Fish" button. */
  action?: React.ReactNode;
  /** Optional callback fired after the wallet drawer closes. */
  onWake?: () => void;
}) {
  const { t } = useTranslation(["common"]);
  const persona = useBearPersona();
  const { open } = useHibernationDrawer();
  const name = bearName?.trim() || persona.name;
  const defaultAction = (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      className="h-9 gap-2"
      onClick={() => open(onWake)}
    >
      <Fish className="h-4 w-4" aria-hidden />
      {t("common:hibernation.cta")}
    </Button>
  );
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "rounded-xl border border-sky-200/70 bg-sky-50/80 p-4 text-sky-950 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-100",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 dark:bg-sky-900/60">
          <Moon className="h-5 w-5 text-sky-500" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug">
            {t("common:hibernation.title", { name })}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-sky-900/80 dark:text-sky-100/80">
            {t("common:hibernation.body", { name })}
          </p>
          <div className="mt-3">{action ?? defaultAction}</div>
        </div>
      </div>
    </div>
  );
}

