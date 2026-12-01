/**
 * ConceptScopeDrawer.tsx — one mobile-first sheet that answers "is this a
 * standard activity or our own?" and lets the right person change it.
 *
 * The same drawer serves both entry points (activity library card and theme
 * matrix row), and the same drawer serves both tiers — only the wording and the
 * offered actions differ, because a founder writes the shared vocabulary while
 * a family admin can only suggest. Presentation only: the action is a callback.
 */

import { BadgeCheck, Clock3, Loader2, Lock, Send, Star, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerNestedRoot,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  availableConceptScopeActions,
  type ConceptScopeAction,
  type ConceptScopeRole,
  type ConceptScopeStatus,
} from "@elija-os/core/symbols/conceptScope";

const STATUS_ICON: Record<ConceptScopeStatus, typeof Star> = {
  standard: Star,
  pending_promote: Clock3,
  pending_retire: Clock3,
  retired: Lock,
  private: UserRound,
};

const ACTION_ICON: Record<ConceptScopeAction, typeof Star> = {
  make_standard: BadgeCheck,
  make_private: Lock,
  propose_standard: Send,
  request_retire: Send,
  withdraw_proposal: Clock3,
};

export function ConceptScopeStatusPill({
  status,
  onClick,
  disabled,
  className,
}: {
  status: ConceptScopeStatus;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useTranslation(["symbols"]);
  const Icon = STATUS_ICON[status];
  const tone =
    status === "standard"
      ? "bg-emerald-100 text-emerald-900"
      : status === "pending_promote" || status === "pending_retire"
        ? "bg-amber-100 text-amber-900"
        : "bg-violet-100 text-violet-900";

  const label = t(`symbols:scope.status.${status}`);
  if (!onClick) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-bold ${tone} ${className ?? ""}`}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={t("symbols:scope.openHint", { label })}
      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-bold disabled:opacity-60 ${tone} ${className ?? ""}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
    </button>
  );
}

export function ConceptScopeDrawer({
  open,
  onOpenChange,
  conceptLabel,
  status,
  role,
  isOrigin = false,
  busy = false,
  error = null,
  onAction,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conceptLabel: string;
  status: ConceptScopeStatus;
  role: ConceptScopeRole;
  /** This family introduced the key — only then may it ask for it back. */
  isOrigin?: boolean;
  busy?: boolean;
  error?: string | null;
  onAction: (action: ConceptScopeAction) => void;
}) {
  const { t } = useTranslation(["symbols", "common"]);
  const actions = availableConceptScopeActions(status, role, { isOrigin });

  return (
    <DrawerNestedRoot open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92dvh] border-0 bg-card text-card-foreground">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-[22px] font-bold tracking-tight">
            {t("symbols:scope.title")}
          </DrawerTitle>
          <DrawerDescription>{conceptLabel}</DrawerDescription>
        </DrawerHeader>

        <div className="space-y-4 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="rounded-3xl bg-background/60 p-4">
            <ConceptScopeStatusPill status={status} />
            <p className="mt-2 text-base leading-relaxed text-foreground">
              {t(`symbols:scope.explain.${status}`)}
            </p>
          </div>

          {actions.length === 0 ? (
            <p className="rounded-3xl bg-muted/50 p-4 text-base text-foreground">
              {t(`symbols:scope.noAction.${role}`)}
            </p>
          ) : (
            <div className="space-y-2">
              {actions.map((action) => {
                const Icon = ACTION_ICON[action];
                return (
                  <button
                    key={action}
                    type="button"
                    disabled={busy}
                    onClick={() => onAction(action)}
                    className="flex min-h-[3.25rem] w-full items-center gap-3 rounded-2xl bg-primary px-4 py-3 text-left text-base font-bold text-primary-foreground disabled:opacity-60"
                  >
                    {busy ? (
                      <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden />
                    ) : (
                      <Icon className="h-5 w-5 shrink-0" aria-hidden />
                    )}
                    <span className="min-w-0">
                      <span className="block">{t(`symbols:scope.action.${action}.label`)}</span>
                      <span className="block text-sm font-medium opacity-90">
                        {t(`symbols:scope.action.${action}.hint`)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {error ? (
            <p
              role="alert"
              className="rounded-2xl bg-destructive/15 px-4 py-3 text-sm font-semibold text-destructive"
            >
              {error}
            </p>
          ) : null}

          <p className="text-sm text-muted-foreground">{t("symbols:scope.energyNote")}</p>
        </div>
      </DrawerContent>
    </DrawerNestedRoot>
  );
}
