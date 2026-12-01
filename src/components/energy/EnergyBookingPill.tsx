import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { requestEnergyAccountPane } from "@/lib/energy/accountPaneBus";
import { cn } from "@/lib/utils";

export function EnergyBookingPill({
  points,
  label,
  undoLabel,
  onUndo,
  icon,
  meta,
  className,
}: {
  points: number;
  label: string;
  undoLabel?: string;
  onUndo?: () => void;
  icon?: ReactNode;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center rounded-full p-1 pl-2.5 font-semibold tabular-nums",
        points < 0 ? "value-energy-minus" : "value-energy-plus",
        className,
      )}
    >
      {icon ? <span className="mr-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/70 text-slate-800">{icon}</span> : null}
      <Button
        type="button"
        variant="ghost"
        onClick={(event) => {
          event.stopPropagation();
          requestEnergyAccountPane(points < 0 ? "minus" : "plus");
        }}
        aria-label={label}
        className="focus-ring h-9 rounded-full px-0 text-base hover:bg-transparent hover:text-inherit"
      >
        <span className="whitespace-nowrap">
          {points < 0 ? "−" : "+"}
          {Math.abs(points)}
          <span className="ml-0.5 text-sm font-semibold">%</span>
        </span>
        {meta ? <span className="ml-1.5 text-sm font-medium opacity-80">{meta}</span> : null}
      </Button>
      {onUndo ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={(event) => {
            event.stopPropagation();
            onUndo();
          }}
          aria-label={undoLabel}
          title={undoLabel}
          className="focus-ring ml-1 h-9 w-9 rounded-full bg-white/70 text-slate-800 ring-1 ring-slate-900/10 hover:bg-white/90 hover:text-slate-900"
        >
          <RotateCcw className="h-4 w-4" aria-hidden />
        </Button>
      ) : null}
    </span>
  );
}