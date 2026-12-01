/**
 * ProvenanceBadge.tsx — where an installed theme came from.
 *
 * A copy of an official Elija OS theme wears the official pastel-blue surface
 * so its lineage is obvious at a glance, without pretending to BE official
 * (the tenant's own copy is always private). Community copies get the
 * community green. Everything else renders nothing.
 */

import { BadgeCheck, Download } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

export type OriginVisibility = "official" | "community" | "private" | null | undefined;

export function ProvenanceBadge({
  originVisibility,
  className,
}: {
  originVisibility: OriginVisibility;
  className?: string;
}) {
  const { t } = useTranslation(["symbols"]);
  if (originVisibility !== "official" && originVisibility !== "community") return null;

  const isOfficial = originVisibility === "official";
  const Icon = isOfficial ? BadgeCheck : Download;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-bold",
        isOfficial
          ? "bg-[var(--badge-official)] text-[var(--badge-official-fg)] ring-1 ring-inset ring-white/25 shadow-sm"
          : "bg-[var(--badge-community)] text-[var(--badge-community-fg)] shadow-sm",
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {t(`symbols:store.provenance.${originVisibility}`)}
    </span>
  );
}
