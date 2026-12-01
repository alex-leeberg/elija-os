/**
 * App shim over `@elija-os/core/time/berlinNow`.
 *
 * The core package exposes pure primitives with an injectable `now()`
 * provider. Here we wire in the dev/preview `getMockNow()` time-warp so
 * `?mockTime=HH:MM` continues to work app-wide, and expose the React
 * `useBerlinMinutesOfDay` hook that shouldn't live in the kernel.
 */
import { useEffect, useState } from "react";

import {
  berlinMinutesOfDay,
  setNowProvider,
} from "@elija-os/core/time/berlinNow";

import { getMockNow } from "./mockNow";

// Register the mock-aware provider once at module load. Idempotent.
setNowProvider(() => getMockNow() ?? new Date());

export {
  FAMILY_TIMEZONE,
  berlinDateISO,
  berlinDayKey,
  berlinHHMM,
  berlinMinutesOfDay,
  berlinMinutesSinceMidnight,
  elijaDayKey,
  ELIJA_DAY_ROLLOVER_HOUR,
  hhmmToMinutes,
  now,
} from "@elija-os/core/time/berlinNow";

/**
 * React hook returning the current Berlin minute-of-day, ticking on the
 * supplied interval (default 30s).
 */
export function useBerlinMinutesOfDay(intervalMs = 30_000): number {
  const [m, setM] = useState<number>(() => berlinMinutesOfDay());
  useEffect(() => {
    const tick = () => setM(berlinMinutesOfDay());
    tick();
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return m;
}
