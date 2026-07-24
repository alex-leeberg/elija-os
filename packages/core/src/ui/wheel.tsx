import { useEffect, useRef } from "react";

import { cn } from "../utils/cn";

/**
 * Shared scroll-snap wheel primitive used by NumberDrawerField and
 * MeasurementWheelDrawer. Vertical iOS-style picker, no native keyboard.
 *
 * ITEM_H must match the leading-[44px] / h-11 row height below.
 *
 * Loop mode (`loop=true`) renders three identical copies of `options`
 * back-to-back. The user starts in the middle copy; after each fling settles
 * we silently recenter (no behaviour:"smooth") so an upward swipe from `000`
 * lands on `990` and a downward swipe from `990` lands on `000` — native CSS
 * scroll-snap and momentum are preserved because the recenter happens while
 * the scroller is idle and the value under the cursor is identical.
 *
 * Wave 3 extraction: moved here from `src/components/ui/wheel.tsx`, which
 * now re-exports these symbols so existing imports (`@/components/ui/wheel`)
 * keep working across the tenant/kernel split.
 */
export const WHEEL_ITEM_H = 44;

/** Pure helper: map a raw render-index to the canonical option in loop mode. */
export function loopSelectedValue<T>(rawIdx: number, options: T[]): T | undefined {
  if (options.length === 0) return undefined;
  const n = options.length;
  return options[((rawIdx % n) + n) % n];
}

/**
 * Pure helper: how many rows to silently jump after a fling settles.
 *   rawIdx in middle block [len, 2*len)  → 0 (stay)
 *   rawIdx in first block  [0, len)      → +len (jump down to middle copy)
 *   rawIdx in last block   [2*len, 3*len)→ -len (jump up to middle copy)
 */
export function loopRecenterDelta(rawIdx: number, len: number): number {
  if (len <= 0) return 0;
  if (rawIdx < len) return len;
  if (rawIdx >= 2 * len) return -len;
  return 0;
}

export function Wheel({
  options,
  value,
  onChange,
  format,
  ariaLabel,
  width = "w-20",
  loop = false,
}: {
  options: number[];
  value: number;
  onChange: (n: number) => void;
  format?: (n: number) => string;
  ariaLabel: string;
  /** Tailwind width class for the wheel column. Defaults to w-20. */
  width?: string;
  /** When true, the wheel becomes circular (e.g. fraction wheel 000↔990). */
  loop?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  const seededRef = useRef(false);

  const len = options.length;
  const rendered = loop ? [...options, ...options, ...options] : options;

  useEffect(() => {
    seededRef.current = false;
  }, [options]);

  useEffect(() => {
    const el = ref.current;
    if (!el || len === 0) return;
    const idx = options.indexOf(value);
    if (idx < 0) return;
    if (loop) {
      if (seededRef.current) return;
      seededRef.current = true;
      el.scrollTo({ top: (len + idx) * WHEEL_ITEM_H, behavior: "auto" });
    } else {
      el.scrollTo({ top: idx * WHEEL_ITEM_H, behavior: "auto" });
    }
  }, [value, options, loop, len]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let recenterTimer: ReturnType<typeof setTimeout> | null = null;

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const rawIdx = Math.round(el.scrollTop / WHEEL_ITEM_H);
        if (loop) {
          const next = loopSelectedValue(rawIdx, options);
          if (next != null && next !== valueRef.current) onChange(next);
        } else {
          const clamped = Math.max(0, Math.min(options.length - 1, rawIdx));
          const next = options[clamped];
          if (next != null && next !== valueRef.current) onChange(next);
        }
      });

      if (loop) {
        if (recenterTimer) clearTimeout(recenterTimer);
        recenterTimer = setTimeout(() => {
          const rawIdx = Math.round(el.scrollTop / WHEEL_ITEM_H);
          const delta = loopRecenterDelta(rawIdx, len);
          if (delta !== 0) {
            el.scrollTo({
              top: el.scrollTop + delta * WHEEL_ITEM_H,
              behavior: "auto",
            });
          }
        }, 150);
      }
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      if (recenterTimer) clearTimeout(recenterTimer);
      el.removeEventListener("scroll", onScroll);
    };
  }, [options, onChange, loop, len]);

  return (
    <div className={cn("relative h-[220px] select-none", width)}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-11 rounded-xl bg-secondary/60 ring-1 ring-border/40"
      />
      <div
        ref={ref}
        role="listbox"
        aria-label={ariaLabel}
        className="h-full overflow-y-scroll snap-y snap-mandatory scrollbar-none"
        style={{ scrollPaddingTop: WHEEL_ITEM_H * 2 }}
      >
        <div style={{ height: WHEEL_ITEM_H * 2 }} />
        {rendered.map((o, i) => {
          const isCanonical = !loop || (i >= len && i < 2 * len);
          return (
            <div
              key={loop ? `${i}-${o}` : o}
              role={isCanonical ? "option" : "presentation"}
              aria-hidden={!isCanonical}
              aria-selected={isCanonical ? o === value : undefined}
              className={cn(
                "h-11 flex items-center justify-center leading-none font-mono text-base snap-center tabular-nums transition-colors",
                o === value
                  ? "text-foreground font-semibold"
                  : "text-muted-foreground/50",
              )}
            >
              {format ? format(o) : o}
            </div>
          );
        })}
        <div style={{ height: WHEEL_ITEM_H * 2 }} />
      </div>
    </div>
  );
}

export function wheelRange(start: number, endInclusive: number, step: number): number[] {
  const arr: number[] = [];
  for (let v = start; v <= endInclusive; v += step) arr.push(v);
  return arr;
}
