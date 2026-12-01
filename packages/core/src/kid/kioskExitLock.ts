/**
 * Parent-view lock — how long the Kid View exit control must be held before
 * the parent face comes back. Configurable per device class so a parent's
 * phone can switch with a single tap while the child's tablet stays locked.
 *
 * Pure + React-free; tested in kioskExitLock.test.ts.
 */

export type KidExitDeviceClass = "phone" | "tablet";

export type KidExitHoldSettings = {
  phone: number;
  tablet: number;
};

export const KID_EXIT_HOLD_MIN = 0;
export const KID_EXIT_HOLD_MAX = 8;

export const DEFAULT_KID_EXIT_HOLD: KidExitHoldSettings = { phone: 0, tablet: 4 };

/** Phone below the tablet breakpoint, in both orientations. */
export const KID_EXIT_TABLET_MIN_WIDTH = 768;

/** DB value → UI value. Garbage falls back to the device default. */
export function parseHoldSeconds(value: unknown, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const rounded = Math.round(value);
  return Math.max(KID_EXIT_HOLD_MIN, Math.min(KID_EXIT_HOLD_MAX, rounded));
}

/** UI value → DB value (always a clamped integer). */
export function serializeHoldSeconds(value: number): number {
  return parseHoldSeconds(value, KID_EXIT_HOLD_MIN);
}

/** All selectable steps: 0 (single tap) plus 1..8 seconds. */
export function holdSecondsOptions(): number[] {
  const options: number[] = [];
  for (let i = KID_EXIT_HOLD_MIN; i <= KID_EXIT_HOLD_MAX; i += 1) options.push(i);
  return options;
}

/** Which configured value applies to a viewport width. */
export function deviceClassForWidth(width: number): KidExitDeviceClass {
  if (!Number.isFinite(width) || width <= 0) return "tablet";
  return width < KID_EXIT_TABLET_MIN_WIDTH ? "phone" : "tablet";
}

/** Milliseconds the gesture machine should use; 0 ⇒ single tap exits. */
export function effectiveHoldMs(
  settings: KidExitHoldSettings | null | undefined,
  deviceClass: KidExitDeviceClass,
): number {
  const source = settings ?? DEFAULT_KID_EXIT_HOLD;
  const seconds = parseHoldSeconds(
    source[deviceClass],
    DEFAULT_KID_EXIT_HOLD[deviceClass],
  );
  return seconds * 1000;
}
