import { useEffect, useState, useCallback } from "react";

import { supabase } from "@/integrations/supabase/client";

export type TagDisplayMode = "text" | "auto-symbol" | "custom-icon";

const DEFAULT_MODE: TagDisplayMode = "auto-symbol";
const STORAGE_KEY = "elija.tagDisplayMode";

function isMode(value: unknown): value is TagDisplayMode {
  return value === "text" || value === "auto-symbol" || value === "custom-icon";
}

function readLocal(): TagDisplayMode {
  if (typeof window === "undefined") return DEFAULT_MODE;
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return isMode(v) ? v : DEFAULT_MODE;
  } catch {
    return DEFAULT_MODE;
  }
}

/**
 * Per-user preference for how tag chips render. Persisted to Supabase
 * `auth.users.user_metadata.tagDisplayMode` so it follows the user across
 * devices, with localStorage as an offline-safe write-through cache so the
 * choice is instant and survives auth fetch failures.
 */
export function useTagDisplayMode() {
  const [mode, setModeState] = useState<TagDisplayMode>(() => readLocal());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const remote = data.user?.user_metadata?.tagDisplayMode;
        if (cancelled) return;
        if (isMode(remote)) {
          setModeState(remote);
          try {
            window.localStorage.setItem(STORAGE_KEY, remote);
          } catch {
            /* ignore */
          }
        }
      } catch {
        /* offline / signed-out — keep local value */
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setMode = useCallback((next: TagDisplayMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    // Fire-and-forget; UI already reflects the choice.
    supabase.auth
      .updateUser({ data: { tagDisplayMode: next } })
      .catch((err) => console.warn("[useTagDisplayMode] failed to persist", err));
  }, []);

  return { mode, setMode, ready };
}
