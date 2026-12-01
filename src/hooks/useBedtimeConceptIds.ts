import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Activities the family marked as "Nacht-Ruhe". Checking one off in Kid View
 * starts night mode; unmarked activities fall back to the bedtime labels.
 */
export function useBedtimeConceptIds() {
  const [ids, setIds] = useState<Map<string, boolean>>(new Map());
  useEffect(() => {
    let alive = true;
    void (supabase as any)
      .from("activity_concepts")
      .select("id, is_bedtime")
      .not("is_bedtime", "is", null)
      .then(({ data }: { data: Array<{ id: string; is_bedtime: boolean }> | null }) => {
        if (alive && data) setIds(new Map(data.map((r) => [r.id, r.is_bedtime])));
      });
    return () => {
      alive = false;
    };
  }, []);
  return ids;
}
