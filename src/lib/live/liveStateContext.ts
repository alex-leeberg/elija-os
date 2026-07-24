/**
 * liveStateContext — lightweight context + hook + types shared between
 * the public `LiveStateProvider` wrapper and the lazy-loaded
 * `LiveStateProviderInner` worker.
 *
 * This module deliberately has ZERO `@/server/*` imports so it is safe to
 * be reached eagerly from `src/routes/__root.tsx`. The TanStack
 * import-protection plugin denies static `@/server/**` imports in the
 * root SSR pre-bundle (the splitter has not yet whitelisted them at that
 * point), so all serverFn-dependent logic must live in a code-split
 * chunk — see `LiveStateProviderInner.tsx`.
 */
import { createContext, useContext } from "react";

import type { PlannerQueueItem } from "@/types/elija";

export type LiveStateStatus = "idle" | "loading" | "ready" | "error";

export type LiveMatrixAsset = {
  conceptId: string;
  conceptKey: string;
  label: string;
  glyph: string;
  asset: { signedUrl: string | null } | null;
};

export type LiveAdminConcept = {
  id: string;
  conceptKey: string;
  label: string;
  tags: string[];
  defaultMinDurationSeconds: number;
  defaultEstimatedDurationMinutes?: number | null;
  priority?: number;
};

export type LiveAvailableTag = { tag: string; usageCount: number };

/**
 * Phase 5 — Kid View display settings sourced from the family's
 * `family_device_settings` row. The whole Kid View canvas reads from this
 * (night-mode scene, wake-up reset, routine display mode) instead of the
 * legacy IDB snapshot.
 */
export type LiveKidViewSettings = {
  kidViewRoutineDisplay: "unpack" | "card";
  nightModeSettings: {
    enabled: boolean;
    enabledType: "amber-lava" | "sand-pendulum";
    wakeUpTime: string;
  };
};

export const DEFAULT_LIVE_KID_VIEW_SETTINGS: LiveKidViewSettings = {
  kidViewRoutineDisplay: "unpack",
  nightModeSettings: {
    enabled: false,
    enabledType: "amber-lava",
    wakeUpTime: "06:30",
  },
};

export type LiveStateContextValue = {
  hasAdminSession: boolean;
  familyId: string | null;
  livePlannerQueueToday: PlannerQueueItem[] | null;
  liveMatrixAssets: LiveMatrixAsset[] | null;
  liveConcepts: LiveAdminConcept[] | null;
  liveAvailableTags: LiveAvailableTag[] | null;
  /** Phase 5 — Kid View family settings; null until first cloud fetch lands. */
  liveKidViewSettings: LiveKidViewSettings | null;
  status: LiveStateStatus;
  refresh: () => Promise<void>;
};

export const LIVE_STATE_DEFAULT: LiveStateContextValue = {
  hasAdminSession: false,
  familyId: null,
  livePlannerQueueToday: null,
  liveMatrixAssets: null,
  liveConcepts: null,
  liveAvailableTags: null,
  liveKidViewSettings: null,
  status: "idle",
  refresh: async () => {},
};

export const LiveStateContext = createContext<LiveStateContextValue>(LIVE_STATE_DEFAULT);

export function useLiveState(): LiveStateContextValue {
  return useContext(LiveStateContext);
}
