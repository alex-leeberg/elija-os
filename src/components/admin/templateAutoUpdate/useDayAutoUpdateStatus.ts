import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { acknowledgeDayAutoUpdateInPlanFn, getDayAutoUpdateStatusFn } from "@/server/templateAutoUpdate.functions";
import type { DayAutoUpdateStatus } from "@/server/templateAutoUpdate.server";

import { useTemplateAutoUpdates } from "./useTemplateAutoUpdates";
import { createDayStatusCache } from "./dayStatusCache";

const dayCache = createDayStatusCache<DayAutoUpdateStatus>();
let currentUser: string | null = null;
const invalidatedStates = new WeakSet<object>();
const INVALIDATE_EVENT = "elija:day-status-invalidate";

/** Drop remembered day statuses and re-read every mounted bear line (e.g. after "Heute anders"). */
export function invalidateDayAutoUpdateStatus() {
  dayCache.clear();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(INVALIDATE_EVENT));
}

/**
 * One day's bear status. Loads in parallel with the shared auto-update state
 * Initial state hydration never interrupts the parallel day read. Later
 * changes invalidate short-lived memory; concurrent surfaces share one read.
 */
export function useDayAutoUpdateStatus(planDate: string | null | undefined) {
  const templateUpdates = useTemplateAutoUpdates(Boolean(planDate));
  const { state } = templateUpdates;
  const [status, setStatus] = useState<DayAutoUpdateStatus | null | undefined>(() =>
    currentUser && planDate ? dayCache.peek(`${currentUser}:${planDate}`) : undefined,
  );
  const previousState = useRef(state);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (previousState.current && state && previousState.current !== state) {
      if (!invalidatedStates.has(state)) {
        dayCache.clear();
        invalidatedStates.add(state);
      }
      setRevision((v) => v + 1);
    }
    previousState.current = state;
  }, [state]);

  useEffect(() => {
    const bump = () => setRevision((v) => v + 1);
    window.addEventListener(INVALIDATE_EVENT, bump);
    return () => window.removeEventListener(INVALIDATE_EVENT, bump);
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user.id ?? null;
      if (user !== currentUser) {
        currentUser = user;
        dayCache.clear();
        setStatus(undefined);
        setRevision((v) => v + 1);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let alive = true;
    if (!planDate) {
      setStatus(null);
      return;
    }
    void (async () => {
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session) {
        if (alive) setStatus(null);
        return;
      }
      try {
        const next = await dayCache.load(`${session.user.id}:${planDate}`, () =>
          getDayAutoUpdateStatusFn({ data: { accessToken: session.access_token, planDate } }),
        );
        if (alive) setStatus(next);
      } catch (err) {
        console.warn("[templateAutoUpdate] day status failed", err);
        if (alive) setStatus(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [planDate, revision]);

  const acknowledgeInPlan = useCallback(async () => {
    if (!planDate) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const next = await acknowledgeDayAutoUpdateInPlanFn({ data: { accessToken: data.session.access_token, planDate } });
    dayCache.clear();
    dayCache.set(`${data.session.user.id}:${planDate}`, next);
    setStatus(next);
  }, [planDate]);

  // A different day must never flash the previous day's sentence.
  const current = status === null ? null : status?.planDate === planDate ? status
    : currentUser && planDate ? dayCache.peek(`${currentUser}:${planDate}`) : undefined;
  return { ...templateUpdates, status: current, acknowledgeInPlan };
}
