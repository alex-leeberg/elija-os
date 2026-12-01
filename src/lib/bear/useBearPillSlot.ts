/**
 * useBearPillSlot — React binding for the "only ONE Bear question" rule.
 *
 * Pass whether this surface WANTS to show its pill; get back whether it MAY.
 * The claim is released automatically on unmount, so a navigation can never
 * leave a stale claim behind and block the next question.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";

import {
  activeBearPillId,
  claimBearPill,
  releaseBearPill,
  subscribeBearPills,
} from "./bearPillStore";

export function useBearPillSlot(id: string, priority: number, wanted: boolean): boolean {
  useEffect(() => {
    if (wanted) claimBearPill(id, priority);
    else releaseBearPill(id);
  }, [id, priority, wanted]);

  useEffect(() => () => releaseBearPill(id), [id]);

  const active = useSyncExternalStore(
    useCallback((listener: () => void) => subscribeBearPills(listener), []),
    activeBearPillId,
    () => null,
  );

  return wanted && active === id;
}
