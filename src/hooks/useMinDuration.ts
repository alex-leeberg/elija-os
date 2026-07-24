/**
 * useMinDuration — hold a "still loading" flag for at least `minMs` after the
 * upstream loading flag flips, so a cache-hit doesn't flash a sub-frame
 * skeleton on the user. Apple-style: a placeholder either feels intentional
 * or never appears at all.
 */
import { useEffect, useRef, useState } from "react";

export function useMinDuration(active: boolean, minMs = 250): boolean {
  const [held, setHeld] = useState(active);
  const startedAtRef = useRef<number | null>(active ? Date.now() : null);

  useEffect(() => {
    if (active) {
      if (startedAtRef.current === null) startedAtRef.current = Date.now();
      setHeld(true);
      return;
    }
    const startedAt = startedAtRef.current ?? Date.now();
    const elapsed = Date.now() - startedAt;
    const remaining = Math.max(0, minMs - elapsed);
    if (remaining === 0) {
      startedAtRef.current = null;
      setHeld(false);
      return;
    }
    const id = window.setTimeout(() => {
      startedAtRef.current = null;
      setHeld(false);
    }, remaining);
    return () => window.clearTimeout(id);
  }, [active, minMs]);

  return held;
}
