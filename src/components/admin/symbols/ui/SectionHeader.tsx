/**
 * SectionHeader.tsx — bold title + muted subline + optional trailing action.
 *
 * Mobile-first: the text column can shrink and truncate, the action never
 * does (see responsive layout rules).
 */

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function SectionHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3",
        className,
      )}
    >
      <div className="min-w-0">
        <h3 className="truncate text-[22px] font-bold tracking-tight text-foreground">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
