/**
 * School / holiday marks of the family's region (subscribed holiday calendar,
 * refreshed daily by the holiday-sync job). Read-only, 30 days ahead.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { CalendarMark } from "@elija-os/core/kid/promisePlan";

const cache = new Map<string, CalendarMark[]>();

export function useSchoolCalendar(familyId: string | null | undefined): CalendarMark[] {
  const [marks, setMarks] = useState<CalendarMark[]>(() => (familyId ? cache.get(familyId) ?? [] : []));
  useEffect(() => {
    if (!familyId) return;
    if (cache.has(familyId)) { setMarks(cache.get(familyId)!); return; }
    let alive = true;
    void (async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sb = supabase as any;
      const { data: s } = await sb.from("family_settings").select("region_code").eq("family_id", familyId).maybeSingle();
      const region = (s?.region_code as string) || "DE-BY";
      const fmt = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);
      const from = fmt(new Date());
      const to = fmt(new Date(Date.now() + 30 * 86_400_000));
      const { data } = await sb.from("calendar_days").select("date, kind, name").eq("region_code", region).gte("date", from).lte("date", to).eq("is_deleted", false);
      const rows = (data ?? []) as CalendarMark[];
      cache.set(familyId, rows);
      if (alive) setMarks(rows);
    })();
    return () => { alive = false; };
  }, [familyId]);
  return marks;
}
