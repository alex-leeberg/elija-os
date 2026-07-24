import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

export type CompletedPlannedItem = {
  id: string;
  conceptId: string;
  label: string;
  symbol: string;
  completedAt: string;
  position: number;
};

/**
 * Phase 8 — completed-today block sourced directly from `planned_day_items`
 * (the new single source of truth). Subscribes to realtime so the list
 * updates the instant Elija marks something done on the iPad.
 */
export function useCompletedPlannedDay(familyId: string | null, planDate: string) {
  const [items, setItems] = useState<CompletedPlannedItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const refresh = useCallback(async () => {
    if (!familyId) return;
    const { data, error } = await supabase
      .from("planned_day_items")
      .select(
        "id, label, symbol, concept_key, activity_concept_id, position, completed_at, is_routine, planned_days!inner(plan_date, family_id)",
      )
      .eq("family_id", familyId)
      .eq("planned_days.plan_date", planDate)
      .eq("is_deleted", false)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: true });
    if (error) return;
    const rows = (data ?? []) as Array<{
      id: string;
      label: string;
      symbol: string | null;
      concept_key: string | null;
      activity_concept_id: string | null;
      position: number | null;
      completed_at: string;
      is_routine: boolean | null;
    }>;
    setItems(
      rows
        // Feature 4: routine parents are "plates" — child rows already show
        // up as individual completed entries, so hide the parent to avoid a
        // duplicate "Morning routine" alongside its steps.
        .filter((r) => !r.is_routine)
        .map((r, idx) => ({
          id: r.id,
          conceptId: r.concept_key ?? r.activity_concept_id ?? r.id,
          label: r.label || "Aktivität",
          symbol: r.symbol ?? "□",
          completedAt: r.completed_at,
          position: r.position ?? idx,
        })),
    );
    setHydrated(true);
  }, [familyId, planDate]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!familyId) return;
    const channel = supabase
      .channel(`completed-planned-day:${familyId}:${planDate}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "planned_day_items",
          filter: `family_id=eq.${familyId}`,
        },
        () => void refresh(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [familyId, planDate, refresh]);

  return { completedToday: items, hydrated, refresh };
}
