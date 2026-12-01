/**
 * useElijaDayKey — the live "which day is it?" hook.
 *
 * The live view used to compute `getElijaTodayIso()` once with `useMemo`, so an
 * app left open across the 03:00 Berlin rollover kept showing the finished day
 * (with its checkmarks) until the page was reloaded. This hook re-reads the day
 * key every minute and only re-renders when it actually changes.
 */
import { useEffect, useState } from "react";

import { elijaDayKey } from "@/lib/time/berlinNow";

export function useElijaDayKey(intervalMs = 60_000): string {
  const [key, setKey] = useState<string>(() => elijaDayKey());
  useEffect(() => {
    const tick = () => {
      const next = elijaDayKey();
      setKey((prev) => (prev === next ? prev : next));
    };
    tick();
    const id = window.setInterval(tick, intervalMs);
    const onFocus = () => tick();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [intervalMs]);
  return key;
}
