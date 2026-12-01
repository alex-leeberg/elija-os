import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { fetchSupportUnreadCount } from "@/server/support.functions";

const REFRESH_EVENT = "elija:support-unread-refresh";
const POLL_MS = 60_000;

/** Ask every badge to re-count (e.g. after a thread was opened). */
export function requestSupportUnreadRefresh() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(REFRESH_EVENT));
}

/**
 * Founder-only unread count. The support tables are service-role only, so
 * there is no browser realtime channel; the count refreshes every minute, on
 * focus and whenever the inbox signals a change.
 */
export function useSupportUnread(enabled: boolean): number {
  const load = useServerFn(fetchSupportUnreadCount);
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setCount(0);
      return;
    }
    let cancelled = false;
    const refresh = async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken || cancelled) return;
        const res = await load({ data: { accessToken } });
        if (!cancelled) setCount(res.count);
      } catch {
        // Silent: the dot is a hint, never an error surface.
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener(REFRESH_EVENT, refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(REFRESH_EVENT, refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, load]);

  return count;
}
