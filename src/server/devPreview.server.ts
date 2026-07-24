import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getDeviceActiveSymbols } from "./plannerSync.server";
import {
  DEFAULT_OFFLINE_SNAPSHOT,
  type PlannerQueueItem,
} from "@/types/elija";
import type { PlannerCloudSnapshot } from "@/lib/sync/cloudTypes";
import { normalizeDaySegment, normalizeTimeAnchor } from "@/lib/planner/daySegments";

/**
 * Lovable Editor Preview snapshot.
 *
 * Returns a real planner snapshot (queue + active symbols) for the FIRST
 * family in the database, intended ONLY for visual development inside the
 * Lovable in-editor preview iframe. Production deploys (`NODE_ENV=production`)
 * always return the local fallback so no real-family data is ever exposed
 * unauthenticated on `elija.life` / `elija.lovable.app`.
 *
 * The same data flows through the same-origin `/api/symbol-asset/*` proxy,
 * so images render exactly as they would for a logged-in device — but
 * without needing IndexedDB hydration or a real device PIN session.
 */
export async function getElijaPreviewSnapshotInternal(): Promise<PlannerCloudSnapshot> {
  // Hard production guard.
  if (process.env.NODE_ENV === "production") {
    return {
      familyId: "preview-disabled",
      fetchedAt: new Date().toISOString(),
      plannerQueueToday: DEFAULT_OFFLINE_SNAPSHOT.plannerQueueToday,
      source: "local-fallback",
    };
  }

  // Pick the oldest family — stable choice across dev sessions.
  const { data: family } = await supabaseAdmin
    .from("families")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!family?.id) {
    return {
      familyId: "preview-empty",
      fetchedAt: new Date().toISOString(),
      plannerQueueToday: DEFAULT_OFFLINE_SNAPSHOT.plannerQueueToday,
      source: "local-fallback",
    };
  }

  const familyId = family.id as string;
  const today = new Date().toISOString().slice(0, 10);

  // v4 Slice C — Store-B read. Resolve today's planned_day for this family,
  // then load its planned_day_items (the same rows the iPad reads).
  const { data: day } = await supabaseAdmin
    .from("planned_days")
    .select("id")
    .eq("family_id", familyId)
    .eq("plan_date", today)
    .eq("is_deleted", false)
    .maybeSingle();

  const [{ data: rows }, symbols] = await Promise.all([
    day
      ? (supabaseAdmin as any)
          .from("planned_day_items")
          .select(
            "id, activity_concept_id, concept_key, label, symbol, position, completed_at, min_duration_seconds, day_segment, start_time, end_time, updated_at, metadata, activity_concepts(concept_key, label)",
          )
          .eq("planned_day_id", day.id)
          .eq("family_id", familyId)
          .eq("is_deleted", false)
          .order("position", { ascending: true })
      : Promise.resolve({ data: [] as any[] }),
    getDeviceActiveSymbols(familyId),
  ]);

  const plannerQueueToday: PlannerQueueItem[] = ((rows ?? []) as any[]).map((row: any, index: number) => {
    const concept = Array.isArray(row.activity_concepts)
      ? row.activity_concepts[0]
      : row.activity_concepts;
    const conceptKey = concept?.concept_key ?? row.activity_concept_id;
    const label = concept?.label ?? "Aktivität";
    const status = (() => {
      if (index === 0) return "active" as const;
      if (index === 1) return "next" as const;
      return "later" as const;
    })();
    return {
      id: row.id,
      conceptId: conceptKey,
      label,
      symbol: (row.metadata as { symbol?: string } | null)?.symbol ?? "🟦",
      status,
      position: row.position ?? index,
      daySegment: normalizeDaySegment(row.day_segment ?? undefined),
      startTime: normalizeTimeAnchor(row.start_time ?? undefined),
      endTime: normalizeTimeAnchor(row.end_time ?? undefined),
      minDurationSeconds: row.min_duration_seconds ?? undefined,
      updatedAt: row.updated_at,
    };
  });

  return {
    familyId,
    fetchedAt: new Date().toISOString(),
    plannerQueueToday:
      plannerQueueToday.length > 0
        ? plannerQueueToday
        : DEFAULT_OFFLINE_SNAPSHOT.plannerQueueToday,
    activeSymbolSet: symbols.activeSymbolSet,
    activeSymbols: symbols.activeSymbols,
    source: "cloud",
  };
}
