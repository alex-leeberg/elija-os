/**
 * Cloud-side type shapes for planner sync.
 *
 * Wave 2 (Sync Sunset finalize): slimmed to the surviving callers.
 * `CloudActiveSymbol` and `PlannerCloudSnapshot` are first-class.
 * The device-token era types (DeviceSessionResult / DeviceCompletionInput /
 * DeviceCompletionResult) are retained as type-only legacy shapes that
 * `plannerSync.server.ts` still references from now-orphaned RPC handlers;
 * those handlers are slated for deletion in a future wave, at which point
 * these types disappear with them. They are NOT used by any client code.
 */

import type {
  ActiveSymbol,
  NightModeSettings,
  PlannerQueueItem,
} from "@/types/elija";

export type CloudActiveSymbol = Omit<ActiveSymbol, "imageBlob" | "imageDataUrl">;

export type CloudPlannerItem = {
  id: string;
  family_id: string;
  activity_concept_id: string;
  concept_key: string;
  label: string;
  symbol: string;
  position: number;
  status: string;
  min_duration_seconds: number;
  scheduled_for: string;
  completed_at: string | null;
  updated_at: string;
};

export type PlannerCloudSnapshot = {
  familyId: string;
  deviceId?: string;
  fetchedAt: string;
  plannerQueueToday: PlannerQueueItem[];
  activeSymbolSet?: { id: string | null; name: string | null; updatedAt: string | null };
  activeSymbols?: Array<CloudActiveSymbol & { signedUrl?: string | null }>;
  /**
   * Family-level toggle controlling how routine rows are rendered in the
   * Kid View. 'unpack' = drop parent rows + flatten children (default).
   * 'card' = keep parent rows with mini-thumb children.
   */
  kidViewRoutineDisplay?: "unpack" | "card";
  /** Cloud-synced Night Mode settings. */
  nightModeSettings?: NightModeSettings;
  /**
   * "cloud" → live read from Postgres (admin session OK)
   * "local-fallback" → caller had no admin session (anonymous)
   * "expired-session" → legacy device-token branch in plannerSync.server.ts
   *   (kept until the orphaned RPC handler is deleted).
   */
  source: "cloud" | "local-fallback" | "expired-session";
};

/* -------------------------------------------------------------------- */
/* Legacy device-token shapes (server-only, dead RPC paths)             */
/* -------------------------------------------------------------------- */

export type DeviceSessionResult = {
  ok: boolean;
  deviceToken?: string;
  familyId?: string;
  deviceId?: string;
  expiresAt?: string;
  error?: string;
};

export type DevicePlannerEventInput = {
  deviceToken?: string;
  mutationId: string;
  eventType:
    | "activity_started"
    | "activity_completed"
    | "timer_rejected_drag"
    | "panic_override"
    | "child_pause"
    | "child_continue"
    | "child_help"
    | "child_delay"
    | "child_flow";
  plannerItemId?: string;
  plannedDayItemId?: string;
  localQueueItemId: string;
  conceptId: string;
  label: string;
  position: number;
  occurredAt: string;
  location?: { latitude: number; longitude: number; accuracy?: number };
};

export type DeviceCompletionInput = DevicePlannerEventInput;

export type DeviceCompletionResult = {
  ok: boolean;
  replayed?: boolean;
  error?: string;
};

