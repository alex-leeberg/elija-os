/**
 * EnergyValuePill — one term of the energy equation, as compact as possible.
 *
 *   start  → phone: one tappable sunrise circle; from `sm`: sunrise glyph plus
 *            the morning value. The booking pills keep the scarce phone width.
 *   minus  → red value pill INSIDE the neutral pill: "− 12 %"
 *   plus   → green value pill inside the neutral pill: "+ 9 %"
 *
 * The sign lives in the coloured value pill, right next to its number, which
 * removes the old gap between a circle and a separate figure. Every pill shows
 * `%`: the account is 0–100 percentage points, so bookings are percentage
 * points too. Colour is never the only signal — the sign and the real activity
 * pictures say the same thing.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronRight, Minus, Plus, Sunrise } from "lucide-react";

import type { AccountEntry } from "@elija-os/core/energy/account";
import { thumbCapacity } from "@elija-os/core/energy/thumbCapacity";
import { cn } from "@/lib/utils";

import { EnergyPillThumbs } from "./EnergyPillThumbs";

export type EnergyPillTone = "start" | "minus" | "plus";

const VALUE_SURFACE: Record<Exclude<EnergyPillTone, "start">, string> = {
  minus: "value-energy-minus",
  plus: "value-energy-plus",
};

const SIGN: Record<Exclude<EnergyPillTone, "start">, string> = {
  minus: "−",
  plus: "+",
};

/** The number slides up when a manual correction changes it. */
function AnimatedNumber({ value }: { value: number | string }) {
  return (
    <span className="relative inline-grid overflow-hidden">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={String(value)}
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -14, opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 0.9, 0.28, 1] }}
          className="tabular-nums"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function EnergyValuePill({
  tone,
  value,
  label,
  entries,
  onClick,
  ariaLabel,
  className,
  surface = "dark",
  layout = "compact",
}: {
  tone: EnergyPillTone;
  /** The number, already rounded and unsigned. */
  value: number | string;
  /** Long label — shown from `sm` upwards, where there is room. */
  label?: string;
  /** Booking rows whose pictures ride along (minus / plus only). */
  entries?: AccountEntry[];
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
  surface?: "dark" | "light";
  /** Full-width ledger row used by the spacious Live energy cockpit. */
  layout?: "compact" | "row";
}) {
  const Tag = onClick ? "button" : "div";
  const thumbs = entries && entries.length > 0 ? entries : null;
  const reduceMotion = useReducedMotion();

  /* The picture row fills the real width instead of a hard cap of three. */
  const shellRef = useRef<HTMLDivElement | null>(null);
  const valueRef = useRef<HTMLSpanElement | null>(null);
  const [capacity, setCapacity] = useState(3);

  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!shell || !thumbs) return;
    const measure = () => {
      setCapacity(
        thumbCapacity({
          width: shell.clientWidth - 8,
          reserved: valueRef.current?.offsetWidth ?? 84,
          total: thumbs.length,
        }),
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(shell);
    return () => observer.disconnect();
  }, [thumbs]);

  /* The pill acknowledges a booking with one short pulse. */
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    setPulse((n) => n + 1);
  }, [value]);

  const shown = thumbs ? Math.min(capacity, thumbs.length) : 0;
  const rest = thumbs ? thumbs.length - shown : 0;

  if (layout === "row") {
    const Icon = tone === "start" ? Sunrise : tone === "minus" ? Minus : Plus;
    const signedValue = tone === "start" ? value : `${SIGN[tone]} ${value}`;
    return (
      <Tag
        ref={shellRef as never}
        {...(onClick
          ? { type: "button" as const, onClick, "aria-label": ariaLabel ?? label ?? undefined }
          : {})}
        className={cn(
          "flex min-h-16 w-full min-w-0 items-center gap-3 border-b border-border/70 px-1 text-left last:border-b-0",
          onClick && "focus-ring cursor-pointer rounded-lg transition-colors hover:bg-foreground/10 active:bg-foreground/15",
          className,
        )}
      >
        <span className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-full",
          tone === "start" ? "dot-energy-start" : tone === "minus" ? "dot-energy-minus" : "dot-energy-plus",
        )}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-foreground">{label}</span>
          {thumbs ? (
            <span className="mt-1 flex min-w-0 items-center gap-1.5">
              <EnergyPillThumbs entries={thumbs} max={3} />
              {thumbs.length > 3 ? (
                <span className="text-sm font-semibold tabular-nums text-foreground">+{thumbs.length - 3}</span>
              ) : null}
            </span>
          ) : null}
        </span>
        <motion.span
          key={pulse}
          initial={false}
          animate={reduceMotion ? undefined : { scale: [1, 1.06, 1] }}
          transition={{ duration: 0.3, ease: [0.22, 0.9, 0.28, 1] }}
          className={cn(
            "shrink-0 text-xl font-bold tabular-nums",
            tone === "minus" ? "text-energy-low" : tone === "plus" ? "text-energy-full" : "text-foreground",
          )}
        >
          {signedValue}<span className="ml-0.5 text-sm">%</span>
        </motion.span>
        {onClick ? <ChevronRight className="h-5 w-5 shrink-0 text-foreground/80" aria-hidden="true" /> : null}
      </Tag>
    );
  }

  return (
    <Tag
      ref={shellRef as never}
      {...(onClick
        ? { type: "button" as const, onClick, "aria-label": ariaLabel ?? label ?? undefined }
        : {})}
      className={cn(
        "flex min-h-11 min-w-0 items-center overflow-hidden rounded-full text-left",
        surface === "light" ? "pill-energy-light" : "pill-energy-neutral",
        tone === "start"
          ? "h-11 w-11 shrink-0 justify-center p-0 sm:h-auto sm:w-auto sm:gap-1.5 sm:px-2.5"
          : "gap-1.5 p-1",
        onClick && "focus-ring cursor-pointer transition-transform active:scale-[0.98]",
        className,
      )}
    >
      {tone === "start" ? (
        <>
          <Sunrise className="h-5 w-5 shrink-0 text-foreground" aria-hidden="true" />
          <span className="hidden whitespace-nowrap text-base font-semibold text-foreground sm:inline-flex">
            <AnimatedNumber value={value} />
            <span className="ml-0.5 text-xs font-semibold uppercase">%</span>
          </span>
        </>
      ) : (
        <>
          {/* The circle grew into a pill: sign, number and unit on one fill. */}
          <motion.span
            ref={valueRef}
            key={pulse}
            initial={false}
            animate={reduceMotion ? undefined : { scale: [1, 1.07, 1] }}
            transition={{ duration: 0.3, ease: [0.22, 0.9, 0.28, 1] }}
            className={cn(
              "inline-flex min-h-9 shrink-0 items-center gap-0.5 rounded-full px-2.5 text-base font-semibold",
              VALUE_SURFACE[tone],
            )}
          >
            <span aria-hidden>{SIGN[tone]}</span>
            <AnimatedNumber value={value} />
            <span className="text-xs font-semibold uppercase">%</span>
          </motion.span>

          {/* As many pictures as truly fit; the rest is counted, not clipped. */}
          {thumbs && shown > 0 ? (
            <EnergyPillThumbs
              entries={thumbs}
              max={shown}
              className="min-w-0 flex-1 overflow-hidden"
            />
          ) : null}
          {rest > 0 ? (
            <span className="shrink-0 pr-1.5 text-sm font-semibold tabular-nums text-foreground">
              +{rest}
            </span>
          ) : null}
        </>
      )}
    </Tag>
  );
}
