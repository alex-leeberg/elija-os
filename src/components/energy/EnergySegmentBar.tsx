/**
 * EnergySegmentBar — the gaming-style energy account, 6 segments.
 *
 * Two flavours share this primitive:
 *  - `tone="parent"`: coloured, tappable.
 *  - `tone="kid"`: quiet white band on the blue Kid canvas.
 *
 * One tap sets a segment in both flavours. The long-press lock the Kid bar
 * used to require is gone: on iOS the hold selected page text instead of
 * setting the segment, so the bar was effectively unusable. `touch-action`
 * and `user-select` are pinned off so a tap can never start a selection.
 *
 * A forecast charge renders as ghost segments so parents can see where the day
 * is heading without a second bar.
 */
import { ENERGY_SEGMENTS, chargeToSegments, segmentToCharge } from "@elija-os/core/energy/ledger";
import { Waves } from "lucide-react";
import { cn } from "@/lib/utils";

export function EnergySegmentBar({
  charge,
  forecast,
  tone = "parent",
  size = "default",
  label,
  onSetCharge,
  afterglow,
  afterglowLabel,
  className,
}: {
  charge: number;
  /** Optional projected charge — drawn as ghost segments behind the current one. */
  forecast?: number | null;
  tone?: "parent" | "kid";
  /** `compact` is the sticky toolbox strip; `tall` is the 44px correction
   *  ladder in the account drawer, where a 20px band was too small to hit. */
  size?: "default" | "compact" | "tall";
  label: string;
  onSetCharge?: (charge: number) => void;
  /** Tide Model: afterglow points (0..100) — drawn as a thin "flood" line. */
  afterglow?: number | null;
  afterglowLabel?: string;
  className?: string;
}) {

  const lit = chargeToSegments(charge);
  const ghost = forecast == null ? lit : chargeToSegments(forecast);
  const low = charge < 34;
  const kid = tone === "kid";
  const interactive = !!onSetCharge;

  const flood = afterglow != null && afterglow > 0 ? Math.min(100, Math.round(afterglow)) : 0;
  const bar = (
    <div
      className={cn("flex w-full select-none items-stretch gap-1", className)}
      style={{ touchAction: "manipulation", WebkitUserSelect: "none", userSelect: "none" }}
      role="group"
      aria-label={label}
    >
      {Array.from({ length: ENERGY_SEGMENTS }, (_, index) => {
        const segment = index + 1;
        const isLit = segment <= lit;
        const isGhost = !isLit && segment <= ghost;
        const Tag = interactive ? "button" : "div";
        return (
          <Tag
            key={segment}
            {...(interactive
              ? {
                  type: "button" as const,
                  "aria-label": `${label} – ${segment}/${ENERGY_SEGMENTS}`,
                  onClick: () => {
                    // A tap opens a Bear confirmation; the tick makes that
                    // hand-off feel intentional instead of surprising.
                    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
                      try {
                        navigator.vibrate(8);
                      } catch {
                        /* unsupported / blocked — silence is fine */
                      }
                    }
                    onSetCharge?.(segmentToCharge(segment));
                  },
                }
              : { "aria-hidden": true })}
            className={cn(
              "relative flex-1 overflow-hidden rounded-full transition-colors duration-300",
              size === "compact" ? "h-2" : size === "tall" ? "h-11" : kid ? "h-2.5" : "h-5",
              interactive && "focus-ring cursor-pointer",

              isLit
                ? kid
                  ? "bg-white/90"
                  : low
                    ? "bg-energy-low"
                    : "bg-energy-full"
                : isGhost
                  ? kid
                    ? "bg-white/35"
                    : "bg-energy-forecast"
                  : kid
                    ? "bg-white/15"
                    : "bg-energy-track",
            )}
          />
        );
      })}
    </div>
  );
  if (!flood) return bar;
  return (
    <div className="w-full">
      {bar}
      <div
        className="mt-1 h-1 w-full overflow-hidden rounded-full bg-energy-track"
        role="img"
        aria-label={afterglowLabel ?? `${flood}`}
      >
        <div className="h-full rounded-full bg-energy-low/70" style={{ width: `${flood}%` }} />
      </div>
      {size !== "compact" && !kid && afterglowLabel ? (
        <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold tabular-nums text-muted-foreground" aria-hidden="true">
          <Waves className="h-4 w-4 shrink-0" />
          {afterglowLabel}
        </p>
      ) : null}
    </div>
  );
}
