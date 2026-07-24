/**
 * Lightweight replacement for useAdminPlannerCloud (deleted as part of the
 * Store B migration). All it does is resolve the admin's familyId so other
 * realtime hooks (useCompletedPlannedDay, useLiveDashboard, presence) can
 * scope their channels. No legacy planner_items / templates fetching.
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { getAdminPlannerSyncState } from "@/server/plannerSync.functions";

export type AdminFamilyIdState = "checking" | "ready" | "offline";

export function useAdminFamilyId(): {
  familyId: string | null;
  state: AdminFamilyIdState;
} {
  const getState = useServerFn(getAdminPlannerSyncState);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [state, setState] = useState<AdminFamilyIdState>("checking");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) {
          if (!cancelled) setState("offline");
          return;
        }
        const result = await getState({ data: { accessToken } });
        if (cancelled) return;
        setFamilyId(result.familyId);
        setState("ready");
      } catch {
        if (!cancelled) setState("offline");
      }
    }
    void load();
    function onVisibility() {
      if (document.visibilityState === "visible") void load();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [getState]);

  return { familyId, state };
}
