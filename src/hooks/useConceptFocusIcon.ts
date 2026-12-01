import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SYMBOLS_CHANGED_EVENT } from "@/lib/live/symbolsChangeBus";
import { resolveFocusIcon } from "@elija-os/core/symbols/focusIcon";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cache = new Map<string, string | null>();

/** The activity's chosen Focus-Mode symbol (Lucide name) or null → talker bubble. */
export function useConceptFocusIcon(familyId: string | null | undefined, conceptRef: string | null | undefined) {
  const key = familyId && conceptRef ? `${familyId}:${conceptRef}` : null;
  const [icon, setIcon] = useState<string | null>(key ? cache.get(key) ?? null : null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!familyId) return;
    const invalidate = () => {
      for (const cachedKey of cache.keys()) if (cachedKey.startsWith(`${familyId}:`)) cache.delete(cachedKey);
      setRevision((v) => v + 1);
    };
    const onChange = (event: Event) => {
      if ((event as CustomEvent<{ familyId: string }>).detail?.familyId === familyId) invalidate();
    };
    window.addEventListener(SYMBOLS_CHANGED_EVENT, onChange);
    // Remote changes arrive via LiveStateProvider, which re-dispatches its
    // `symbols:changed` broadcast as this window event — never join its
    // channel here (adding callbacks after subscribe() crashed the Kid View).
    return () => window.removeEventListener(SYMBOLS_CHANGED_EVENT, onChange);
  }, [familyId, conceptRef]);
  useEffect(() => {
    if (!key || !familyId || !conceptRef) { setIcon(null); return; }
    setIcon(cache.get(key) ?? null);
    let alive = true;
    const q = (supabase as any).from("activity_concepts").select("focus_icon, concept_key").eq("family_id", familyId).eq("is_deleted", false);
    void (async () => {
        const { data, error } = await (UUID.test(conceptRef) ? q.eq("id", conceptRef) : q.eq("concept_key", conceptRef)).limit(1).maybeSingle();
        if (error || !alive) return;
        const conceptKey = data?.concept_key ?? (UUID.test(conceptRef) ? null : conceptRef);
        let canonical: string | null = null;
        if (!data?.focus_icon && conceptKey) {
          const result = await (supabase as any).from("concept_registry").select("focus_icon")
            .eq("concept_key", conceptKey).eq("is_canonical", true).is("retired_at", null).maybeSingle();
          if (result.error || !alive) return;
          canonical = result.data?.focus_icon ?? null;
        }
        if (!alive) return;
        const v = resolveFocusIcon(data?.focus_icon, canonical);
        cache.set(key, v);
        setIcon(v);
      })().catch(() => { /* Keep taps usable when the connection is unavailable. */ });
    return () => { alive = false; };
  }, [key, familyId, conceptRef, revision]);
  return icon;
}
