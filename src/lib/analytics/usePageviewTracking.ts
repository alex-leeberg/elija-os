/**
 * usePageviewTracking — one hook, mounted once in `__root.tsx`.
 *
 * Fires a pageview on the first paint and on every router location change.
 * Also feeds the demo journey thread: the sandbox session's technical user id
 * (random, no personal reference) is handed to the tracker so the founder can
 * follow one anonymous visitor through the demo.
 */
import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";

import { setAnalyticsSessionId, trackPageview } from "@/lib/analytics/track";
import { supabase } from "@/integrations/supabase/client";

export function usePageviewTracking(): void {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!cancelled) setAnalyticsSessionId(data.session?.user.id ?? null);
      })
      .catch(() => undefined);

    trackPageview();
    const unsubscribe = router.subscribe("onResolved", () => trackPageview());
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [router]);
}
