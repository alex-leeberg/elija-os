/**
 * PlanEntryRow — the READING variant of the Live plan row.
 *
 * Same anatomy as the row in `SharedQueueEditor`: a full-bleed activity picture
 * on the left that fades into the surface, the title, a badge line, and a slot
 * on the right. No drag handle, no timer, no click — so a protocol surface (the
 * energy account drawer) can show "the rows from the plan" without anyone
 * having to re-learn what a row looks like.
 *
 * The picture is resolved through `useConceptImageMap()`, exactly like the
 * editor row, so the active symbol set decides what is rendered.
 */
import type { ReactNode } from "react";

import { useConceptImageMap } from "@/lib/symbols/useConceptImageMap";
import { cn } from "@/lib/utils";

export function PlanEntryRow({
  conceptId,
  symbol,
  label,
  badges,
  right,
  className,
}: {
  conceptId?: string | null;
  symbol?: string | null;
  label: string;
  badges?: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  const conceptMap = useConceptImageMap();
  const url = conceptId ? conceptMap.get(conceptId) : undefined;

  return (
    <div
      className={cn(
        "relative flex min-h-16 min-w-0 items-stretch overflow-hidden rounded-xl",
        className,
      )}
    >
      <div className="relative w-20 shrink-0 self-stretch select-none">
        <div
          className="absolute inset-0 overflow-hidden"
          style={{
            WebkitMaskImage: "linear-gradient(to right, black 60%, transparent 100%)",
            maskImage: "linear-gradient(to right, black 60%, transparent 100%)",
          }}
        >
          {url ? (
            <img
              src={url}
              alt=""
              draggable={false}
              className="pointer-events-none h-full w-full scale-125 select-none object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-2xl text-slate-500">
              {symbol || "□"}
            </div>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-2 px-2 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold text-slate-800">{label}</p>
          {badges ? (
            <span className="mt-0.5 flex flex-wrap items-center gap-1.5">{badges}</span>
          ) : null}
        </div>
        {right ? <div className="shrink-0">{right}</div> : null}
      </div>
    </div>
  );
}
