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
import type { ChildChoiceMode } from "@elija-os/core/kid/childChoiceMode";
import type { LiveNavigationAction } from "./liveNavigationState";
import type { FocusState } from "@elija-os/core/kid/focusSync";

export type LiveStateStatus = "idle" | "loading" | "ready" | "error";

export type LiveMatrixAsset = {
  conceptId: string;
  conceptKey: string;
  label: string;
  glyph: string;
  /** `storagePath` lets big surfaces mint a sharper copy (see useSymbolImageVariant). */
  asset: { signedUrl: string | null; storagePath?: string | null } | null;
};


export type LiveAdminConcept = {
  id: string;
  conceptKey: string;
  label: string;
  tags: string[];
  defaultMinDurationSeconds: number;
  defaultEstimatedDurationMinutes?: number | null;
  priority?: number;
  childChoiceMode?: ChildChoiceMode;
};

export type LiveAvailableTag = { tag: string; usageCount: number };

/**
 * Phase 5 — Kid View display settings sourced from the family's
 * `family_device_settings` row. The whole Kid View canvas reads from this
 * (night-mode scene, wake-up reset, routine display mode) instead of the
 * legacy IDB snapshot.
 */
export type LiveKidViewSettings = {
  /** Effective Talker-only picture world; changes refresh the speaking board. */
  talkThemeSetId: string | null;
  /** How the bear appears in Kid View while he speaks (family-wide). */
  bearPresence?: "off" | "picture" | "animated";
  kidViewRoutineDisplay: "unpack" | "card";
  /** When true all min-duration timers are ignored (today + future days). */
  timersDisabled: boolean;
  /** Veto & Mitbestimmung: may the child close the active card and pick? */
  vetoEnabled: boolean;
  /** May the child switch the picture style (theme) from their own screen? */
  themeSwitcherEnabled: boolean;
  /** Kid View language; null = follow the parent app language. */
  kidLocale?: string | null;
  /** How many upcoming activities the child sees; "all" = scrollable list. */
  upcomingCount: number | "all";
  /** Seconds the exit control must be held, per device class (0 = single tap). */
  exitHold: { phone: number; tablet: number };
  /** The child's own button in the rail: wording + icon chosen by the family. */
  parentButton: { enabled: boolean; text: string | null; icon: string | null };
  /** Parent announcements play directly unless the family asked for a tap first. */
  parentTalkTap: { bearRequiresTap: boolean; audioRequiresTap: boolean };
  nightModeSettings: {
    enabled: boolean;
    enabledType: "amber-lava" | "sand-pendulum";
    wakeUpTime: string;
  };
};

export const DEFAULT_LIVE_KID_VIEW_SETTINGS: LiveKidViewSettings = {
  talkThemeSetId: null,
  bearPresence: "picture",
  kidViewRoutineDisplay: "unpack",
  timersDisabled: false,
  vetoEnabled: false,
  themeSwitcherEnabled: true,
  kidLocale: null,
  upcomingCount: "all",
  exitHold: { phone: 0, tablet: 4 },
  parentButton: { enabled: true, text: null, icon: null },
  parentTalkTap: { bearRequiresTap: false, audioRequiresTap: false },
  nightModeSettings: {
    enabled: false,
    enabledType: "amber-lava",
    wakeUpTime: "06:30",
  },
};



export type LiveStateContextValue = {
  hasAdminSession: boolean;
  familyId: string | null;
  /** plan_date of the live queue (03:00 Berlin day, or the parent look-ahead). */
  liveDayKey: string | null;
  livePlannerQueueToday: PlannerQueueItem[] | null;
  liveMatrixAssets: LiveMatrixAsset[] | null;
  /** Active shared picture world; changes whenever the central live state refreshes. */
  activeSymbolSetId: string | null;
  liveConcepts: LiveAdminConcept[] | null;
  liveAvailableTags: LiveAvailableTag[] | null;
  /** Phase 5 — Kid View family settings; null until first cloud fetch lands. */
  liveKidViewSettings: LiveKidViewSettings | null;
  status: LiveStateStatus;
  /** Short-lived presentation signal for the fixed parent navigation. */
  latestNavigationAction: { action: LiveNavigationAction; at: string } | null;
  kidFocus: FocusState | null;
  commandKidFocus: (open: boolean) => Promise<void>;
  reportKidFocus: (open: boolean, sequence: number) => Promise<void>;
  refresh: () => Promise<void>;
};

export const LIVE_STATE_DEFAULT: LiveStateContextValue = {
  hasAdminSession: false,
  familyId: null,
  liveDayKey: null,
  livePlannerQueueToday: null,
  liveMatrixAssets: null,
  activeSymbolSetId: null,
  liveConcepts: null,
  liveAvailableTags: null,
  liveKidViewSettings: null,
  status: "idle",
  latestNavigationAction: null,
  kidFocus: null,
  commandKidFocus: async () => {},
  reportKidFocus: async () => {},
  refresh: async () => {},
};

export const LiveStateContext = createContext<LiveStateContextValue>(LIVE_STATE_DEFAULT);

export function useLiveState(): LiveStateContextValue {
  return useContext(LiveStateContext);
}
