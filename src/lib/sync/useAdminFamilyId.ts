/**
 * Lightweight replacement for useAdminPlannerCloud (deleted as part of the
 * Store B migration). All it does is resolve the admin's familyId so other
 * realtime hooks (useCompletedPlannedDay, useLiveDashboard, presence) can
 * scope their channels. No legacy planner_items / templates fetching.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";

import { supabase } from "@/integrations/supabase/client";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getAdminPlannerSyncState } from "@/server/plannerSync.functions";

export type AdminFamilyIdState = "checking" | "ready" | "offline";

export function useAdminFamilyId(): {
  familyId: string | null;
  state: AdminFamilyIdState;
  /** System-level tier flag. False until the identity resolves. */
  isFounder: boolean;
  /** False when this tenant may not read the shared workspace calendar. */
  sharedCalendarAvailable: boolean;
} {
  const getState = useServerFn(getAdminPlannerSyncState);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [state, setState] = useState<AdminFamilyIdState>("checking");
  const [isFounder, setIsFounder] = useState(false);
  const [sharedCalendarAvailable, setSharedCalendarAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) {
          if (!cancelled) {
            setFamilyId(null);
            setIsFounder(false);
            setSharedCalendarAvailable(false);
            setState("offline");
          }
          return;
        }
        const result = await getState({ data: { accessToken } });
        if (cancelled) return;
        setFamilyId(result.familyId);
        setIsFounder(result.isFounder === true);
        setSharedCalendarAvailable(result.sharedCalendarAvailable === true);
        setState("ready");
      } catch {
        if (!cancelled) {
          setIsFounder(false);
          setSharedCalendarAvailable(false);
          setState("offline");
        }
      }
    }
    void load();
    function onVisibility() {
      if (document.visibilityState === "visible") void load();
    }
    document.addEventListener("visibilitychange", onVisibility);
    // In-page sign-in (email/password) never reloads the document, so without
    // this subscription the hook stays "offline" for the whole session and the
    // shell keeps rendering whatever identity it resolved BEFORE the login.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        if (!cancelled) {
          setFamilyId(null);
          setIsFounder(false);
          setSharedCalendarAvailable(false);
          setState("offline");
        }
        return;
      }
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        void load();
      }
    });
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      sub.subscription.unsubscribe();
    };
  }, [getState]);


  return { familyId, state, isFounder, sharedCalendarAvailable };
}
