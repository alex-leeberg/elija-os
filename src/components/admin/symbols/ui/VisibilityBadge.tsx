/**
 * VisibilityBadge.tsx — the semantic tier badge, shared by cards and drawers.
 *
 * Official and Community are loud on purpose (they communicate value at a
 * glance); Private stays quiet slate so the premium tiers pop.
 */

import { BadgeCheck, Globe2, Lock } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

export type SetVisibility = "official" | "community" | "private";

const MAP = {
  official: {
    Icon: BadgeCheck,
    cls: "bg-[var(--badge-official)] text-[var(--badge-official-fg)] ring-1 ring-inset ring-white/25 shadow-sm",
  },
  community: {
    Icon: Globe2,
    cls: "bg-[var(--badge-community)] text-[var(--badge-community-fg)] shadow-sm",
  },
  private: {
    Icon: Lock,
    cls: "bg-[var(--badge-private)] text-[var(--badge-private-fg)]",
  },
} as const;

export function VisibilityBadge({
  visibility,
  className,
}: {
  visibility: SetVisibility;
  className?: string;
}) {
  const { t } = useTranslation(["symbols"]);
  const { Icon, cls } = MAP[visibility];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-bold",
        cls,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {t(`symbols:store.visibility.${visibility}`)}
    </span>
  );
}
