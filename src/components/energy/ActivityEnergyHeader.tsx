import type { ReactNode } from "react";

import { ConceptCardArtwork } from "@/components/admin/symbols/ui/ConceptCardArtwork";
import { cn } from "@/lib/utils";

/**
 * Shared identity header for the activity editor and the energy review.
 * Artwork stays on the right and fades behind the title instead of becoming
 * a full-width banner that changes its crop at every viewport width.
 */
export function ActivityEnergyHeader({
  conceptId,
  label,
  children,
  className,
}: {
  conceptId: string;
  label: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl bg-white/10 p-4 ring-1 ring-white/15",
        className,
      )}
    >
      <ConceptCardArtwork conceptId={conceptId} />
      <div className="relative flex min-h-24 flex-col justify-end gap-2">
        <p className="max-w-[60%] text-xl font-bold leading-tight text-slate-50">
          {label}
        </p>
        {children ? (
          <div className="flex max-w-[70%] flex-wrap items-center gap-1.5">
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}