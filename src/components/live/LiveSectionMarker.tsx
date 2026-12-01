/** Quiet orientation labels around the Now episode and at the end of the day. */
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

const LABEL = {
  before: "planner:nowLine.beforeLabel",
  after: "planner:nowLine.afterLabel",
  end: "planner:nowLine.endLabel",
} as const;

/**
 * Round glass counter in front of a separator word. The key remounts the
 * number so each change slides in; reduced motion shows it still.
 */
export function LiveCountPill({ count, ariaLabel }: { count: number; ariaLabel: string }) {
  return (
    <span
      role="status"
      aria-label={ariaLabel}
      className="inline-flex h-[1.15rem] min-w-[1.15rem] items-center justify-center overflow-hidden rounded-full border border-primary/45 bg-primary/15 px-1 text-[0.7rem] font-bold leading-none tabular-nums text-primary shadow-sm backdrop-blur"
    >
      <span
        key={count}
        aria-hidden
        className="animate-in fade-in slide-in-from-bottom-1 duration-300 motion-reduce:animate-none"
      >
        {count}
      </span>
    </span>
  );
}

export function LiveSectionMarker({
  direction,
  count,
}: {
  direction: "before" | "after" | "end";
  count?: number;
}) {
  const { t } = useTranslation(["planner"]);
  const label = t(LABEL[direction]);
  const showCount = count != null && direction !== "end";
  return (
    <div
      className={cn("flex items-center gap-2 px-12", direction === "before" ? "pb-2 pt-4" : direction === "after" ? "pb-3 pt-2" : "pb-3 pt-3")}
      aria-label={label}
      data-live-section={direction}
    >
      <div className="h-px flex-1 bg-foreground/15" />
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
        {direction === "before" ? <ChevronUp className="h-3.5 w-3.5" aria-hidden /> : null}
        {showCount ? (
          <LiveCountPill
            count={count}
            ariaLabel={t(direction === "before" ? "planner:nowLine.countBeforeAria" : "planner:nowLine.countAfterAria", { count })}
          />
        ) : null}
        {label}
        {direction === "after" ? <ChevronDown className="h-3.5 w-3.5" aria-hidden /> : null}
      </span>
      <div className="h-px flex-1 bg-foreground/15" />
    </div>
  );
}
