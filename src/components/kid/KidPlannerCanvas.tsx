import { nightQuietAudio } from "@elija-os/core/kid/nightMode";
import { BearSpotlight } from "@/components/kid/BearSpotlight";
import { BearPresenceDrawer } from "@/components/kid/BearPresenceDrawer";
import { useBearPresence } from "@/components/kid/useBearPresence";
import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { showBearSpotlight } from "@elija-os/core/kid/bearPresence";
import { isExperienceEmbed } from "@/lib/demo/experienceEmbed";
/**
 * KidPlannerCanvas — the visual planner UI surfaced to the child.
 *
 * Phase 5 (Sync Sunset) — radically simplified. Single source of truth is
 * the shared <LiveStateProvider> (Supabase realtime), end of story. There
 * is no offline IDB snapshot, no PIN device-session, no outbox replay, no
 * service-worker shell cache, no on-device admin shell, no hard-reload
 * sequencer, no kid-side presence broadcast. Everything that used to live
 * in this file as part of the "isolated offline kid app" has been deleted.
 *
 * Mount points:
 *
 *   1. `src/routes/index.tsx` (default, `embedded={false}`).
 *      Standalone "kid face" of the unified app. Requires that the family
 *      has signed in once on this device (Supabase session in
 *      localStorage). If no admin session is present, renders a friendly
 *      sign-in CTA instead of the kid view — there is no PIN pad any more,
 *      no offline fallback; the kid view is a live read of the admin's
 *      data, full stop.
 *
 *   2. `src/routes/admin.live.tsx` (`embedded={true}`).
 *      Rendered as an in-place AnimatePresence overlay inside the admin
 *      Live page. The host already holds the admin session, so this mode
 *      assumes auth is satisfied and never shows the sign-in CTA.
 *
 * Mutations:
 *   - Drag-to-complete → `completePlannedItemFn` (admin auth, direct write
 *     to `planned_day_items.completed_at`). The previous outbox/IDB-replay
 *     path is gone; we no longer need it because the canvas only runs when
 *     the device is online + signed in.
 *
 * Night-mode + routine-display mode:
 *   - Read from `liveKidViewSettings` on `useLiveState()` (fetched once per
 *     refresh cycle from `family_device_settings`). Falls back to safe
 *     defaults until first load resolves.
 */
import { KidLocaleBoundary } from "@/components/kid/KidLocaleBoundary";
import { LocalizedLabel } from "@/components/i18n/LocalizedLabel";
import { useExitDemo } from "@/lib/demo/exitDemo";
import { NightModeScene } from "@/components/kid/NightModeScene";
import { NightTalker } from "@/components/kid/NightTalker";
import { useNightActivityPictures } from "@/components/kid/useNightPictures";
import { useKidNightState } from "@/hooks/useKidNightState";
import { isBedtimeActivity } from "@elija-os/core/kid/nightMode";
import { Link } from "@tanstack/react-router";
import { useDemoMode } from "@/lib/demo/demoMode";
import { createPortal } from "react-dom";
import { AdminAuthGate } from "@/components/auth/AdminAuthGate";

import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,

  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { talkDynamicSentence } from "@elija-os/core/talk/talkDynamic";
import i18n from "i18next";
import { useTranslation } from "react-i18next";

import { ArrowLeft, Check, Footprints, MessageCircle, Loader2, Lock, Palette, Plane, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { useKidFocusState } from "@/hooks/useKidFocusState";
import { useConceptFocusIcon } from "@/hooks/useConceptFocusIcon";
import { LucideDynamicIcon } from "@/components/admin/LucideDynamicIcon";
import { TalkHeaderBadge } from "@/components/kid/TalkHeaderBadge";
import { ProExitBadge } from "@/components/kid/TalkProTile";
import { talkAreaSlotKey } from "@elija-os/core/talk/talkSymbols";
import { KidFocusPanel } from "@/components/kid/KidFocusPanel";
import { Drawer as KidDrawer, DrawerContent as KidDrawerContent, DrawerTitle as KidDrawerTitle } from "@/components/kid/KidSheet";
import { TalkSymbolsDrawer } from "@/components/admin/talk/TalkSymbolsDrawer";
import { useFocusPhraseLinks } from "@/lib/talk/useFocusPhraseLinks";
import { resolveFocusPhrases } from "@elija-os/core/kid/focusMode";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";

import { KidConceptImage } from "@/components/kid/KidConceptImage";
import type { WishPromise } from "@elija-os/core/kid/wishPromise";
import { KidPromiseStrip, openPromiseView, openWishAnswerView, useBearSay, usePromiseChat, WishStatusBadge } from "@/components/kid/KidPromiseStrip";
import { anticipationLine, berlinDay, bearLineFor, gentleNoLine, promiseForWish, replacedWishToday, visiblePromises, promisesFulfilledByNow, pauseForWish, pauseTalkerLine, pauseBearLine } from "@elija-os/core/kid/wishPromise";
import { useWishPromises } from "@/lib/kid/useWishPromises";
import { WishPromiseDrawer, type PromiseDrawerMode } from "@/components/live/WishPromiseDrawer";
import { StartupSplash } from "@/components/branding/StartupSplash";
import { KidOverlayExitButton } from "@/components/kid/KidOverlayExitButton";
import { KidBearButton, KidTalkButton } from "@/components/kid/KidTalkButton";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { RoutineCard } from "@/components/planner/RoutineCard";
import {
  playControlTap,
  playSlotClose,
  playSlotOpen,
  playTimerUnlockChime,
  playVelcroDrag,
  primeElijaAudio,
  pulseElijaHaptics,
  setElijaAudioMuted,
  setElijaSpeechVolumeCap,
} from "@/lib/audio/elijaAudio";
import {
  canCompleteSlot,
  completionSlotGeometry,
  completionStepDelay,
  isNearSlot,
  resolveSlotPhase,
  selectSlotSound,
  type CompletionSlotPhase,
} from "@elija-os/core/kid/completionSlot";
import { resolveKidCardMotionState } from "@elija-os/core/kid/cardMotion";

import { useLiveState } from "@/lib/live/LiveStateProvider";
import { setActiveKidCardId } from "@/lib/kid/activeCardStore";
import KidChoiceDrawer from "@/components/kid/KidChoiceDrawer";
import KidTalkDrawer from "@/components/kid/KidTalkDrawer";
import { shouldAnnounceRemoteDone, claimNowLine, isSameCardFlip, type AnnounceStore } from "@elija-os/core/voice/announceOnce";

/** Survives rebuilt Kid Views, reloads and relaunched PWAs on this device. */
const announceMemo = new Map<string, string>();
function announceStore(): AnnounceStore {
  const memo = announceMemo;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const ss = window.localStorage;
      return { get: (k) => ss.getItem(k), set: (k, v) => ss.setItem(k, v) };
    }
  } catch {
    /* private mode: fall back to memory */
  }
  return { get: (k) => memo.get(k) ?? null, set: (k, v) => void memo.set(k, v) };
}
import { KidPauseActions } from "@/components/kid/KidPauseActions";
import { AutoLogDrawer } from "@/components/live/AutoLogDrawer";
import {
  OPEN_STAGE,
  deferNow,
  holdStage,
  isStageHeld,
  releaseStage,
  STAGE_SAFETY_MS,
  type SpeechStage,
} from "@elija-os/core/voice/speechStage";
import {
  AUTOLOG_IDLE_CLOSE_SECONDS,
  type AutoLogKind,
} from "@elija-os/core/autolog/prompt";
import { resolveAutoLogForItemFn } from "@/server/autolog.functions";
import { getTalkSymbolMapFn } from "@/server/talkSymbols.functions";
import { getTalkWordingMapFn } from "@/server/talkWording.functions";
import { getTalkDynamicTilesFn, logTalkFoodTapFn } from "@/server/talkDynamic.functions";
import { useTalkBoardPrefs } from "@/lib/talk/useTalkBoardPrefs";
import { useBedtimeConceptIds } from "@/hooks/useBedtimeConceptIds";
import type { TalkAreaId } from "@elija-os/core/talk/talkBoard";

import KidThemeDrawer, { type KidThemeTile } from "@/components/kid/KidThemeDrawer";
import { KidMicroStepOverlay } from "@/components/kid/KidMicroStepOverlay";
import { KidMediaControls, type KidMediaRightSlot } from "@/components/kid/KidMediaControls";
import { stepVisibility } from "@elija-os/core/symbols/microSteps";
import { trackEvent } from "@/lib/analytics/track";
import {
  applyChildVetoFn,
  delayCurrentActivityFn,
  getChildChoiceCatalogueFn,
  getKidMicroStepsFn,
  insertChildFlowFn,
} from "@/lib/kid/childChoiceRpc.functions";
import {
  canOpenChoiceDrawerForMode,
  resolveChildChoiceMode,
} from "@elija-os/core/kid/childChoiceMode";
import { selectableFlowConcepts } from "@elija-os/core/kid/childChoice";
import { decideTalkWish } from "@elija-os/core/kid/talkWish";
import {
  DEFAULT_NIGHT_MODE_SETTINGS,
  DEFAULT_SAFE_SPACE_FALLBACK,
  type PlannerQueueItem,
} from "@/types/elija";
import {
  createPlannerState,
  getActiveItem,
  getQueuedItems,
  getTimerProgress,
  isTimerLocked,
  plannerReducer,
} from "@/lib/planner/plannerEngine";
import { shapeQueueForKidView, type KidViewRoutineDisplay } from "@/lib/sync/shapeQueueForKidView";
import { filterOpenKidQueue } from "@/lib/sync/filterOpenKidQueue";
import {
  effectiveMinDurationSeconds,
  limitUpcoming,
  parseUpcomingCount,
} from "@elija-os/core/kid/kidViewDisplay";
import { plannerQueueSignature } from "@/lib/sync/plannerQueueSignature";
import {
  OPTIMISTIC_QUEUE_TTL_MS,
  reconcilePendingQueue,
  type PendingQueueMutation,
} from "@/lib/planner/optimisticQueue";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { requestEnergyLedgerReload } from "@/lib/energy/ledgerChipStore";
import { applyItemLedgerMutation } from "@/lib/energy/energyLedgerStore";
import { guardProgress, readStreakState } from "@/lib/kid/streakGuard";
import { useStreakProtection, publishStreakProtection } from "@/hooks/useStreakProtection";
import { completeKidWithProtectionFn } from "@/lib/kid/streakProtection.functions";


import {
  addPlannedItemFn,
  completePlannedItemFn,
  movePlannedItemFn,
  removePlannedItemFn,
} from "@/server/plannerSync.functions";
import { elijaDayKey } from "@/lib/time/berlinNow";
import { dequeueCompletion, enqueueCompletion, idsForDay, isNetworkFailure, readOutbox } from "@/lib/offline/completionOutbox";
import { togglePlannedItemLockFn } from "@/server/plannerSync.functions";
import { useOfflinePictures } from "@/lib/offline/useOfflinePictures";
import { useIsOnline } from "@/lib/offline/offlineReadinessStore";
import { readDeviceCopy, storeDeviceCopy } from "@/lib/offline/deviceCopy";
import { OfflineDivider } from "@/components/kid/OfflineDivider";
import { restoreTalkPictures, restoreTalkWordings, storeTalkPictures, storeTalkWordings } from "@/lib/offline/talkBoardCache";
import {
  ADULT_MODE_HOLD_MS,
  ADULT_MODE_IDLE_MS,
  isAdultModeExpired,
  moveIdInDay,
  reorderWithActive,
  isAdultItemLocked,
} from "@elija-os/core/kid/adultMode";
import { ActivityEditorHost } from "@/components/admin/symbols/ActivityEditorHost";
import { KidAdultQueue } from "@/components/kid/KidAdultQueue";
import { KidAdultActiveDrop, KidAdultActiveHandle, KidAdultDndProvider } from "@/components/kid/KidAdultDnd";
import type { DragEndEvent } from "@dnd-kit/core";
import { createSerialInsertQueue } from "@elija-os/core/planner/liveInsertTarget";
import {
  recordKidPlannerEventFn,
  type KidPlannerEventInput,
} from "@/lib/kidAnalytics.functions";
import {
  clearSymbolImageVariantCache,
  useSymbolImageVariant,
} from "@/lib/symbols/useSymbolImageVariant";
import { publishSymbolsChanged } from "@/lib/live/symbolsChangeBus";
import { kidThemeSwitcherVisible } from "@elija-os/core/symbols/themeCoverage";
import {
  activateKidThemeRpc,
  listKidThemeOptionsRpc,
} from "@/lib/live/liveStateRpc.functions";
import { cn } from "@/lib/utils";
import { useElijaVoice } from "@/lib/voice/useElijaVoice";
import { useParentTalkReceiver } from "@/lib/kid/useParentTalkReceiver";
import { ParentMessageBanner } from "@/components/kid/ParentMessageBanner";
import { ParentSpeakingBanner } from "@/components/kid/ParentSpeakingBanner";
import { resolveParentButton } from "@elija-os/core/talk/parentButton";
import { useKidNoGesture } from "@/hooks/useKidNoGesture";

const HARD_RELOAD_TIMEOUT_MS = 10_000;

/* -------------------------------------------------------------------------- */
/* One stable two-column stage: a 56px control capsule plus the card lane.     */
/* The controls never own viewport coordinates, so opening a portalled drawer  */
/* cannot move one button independently from the rest of the stage.            */
/* -------------------------------------------------------------------------- */
type PlannerRuntimePhase = "hydrating" | "idle" | "dragging" | "completing" | "resetting" | "night";

export type KidPlannerCanvasProps = {
  /**
   * When true, this canvas is rendered as an in-place overlay inside an
   * already-authenticated admin shell (`/admin/live`). The host owns the
   * exit affordance.
   */
  embedded?: boolean;
  /**
   * Optional override for the visible kiosk-exit button. In embedded mode
   * the host (`/admin/live`) passes this to close the overlay. In standalone
   * mode the canvas falls back to navigating to `/admin/live`.
   */
  onExit?: () => void;
};

export function KidPlannerCanvas(props: KidPlannerCanvasProps = {}) {
  useKidNoGesture(true, !!props.embedded);
  const { embedded = false } = props;
  // Embedded inside /admin/live → host already owns the admin session.
  if (embedded) return <KidPlannerCanvasGated {...props} embedded />;
  // Standalone `/` → gate the whole canvas behind AdminAuthGate so that the
  // OAuth round-trip returns to `/` (not `/admin`) and the iPad stays put.
  return (
    <AdminAuthGate redirectTo="/">
      <KidPlannerCanvasGated {...props} embedded={false} />
    </AdminAuthGate>
  );
}

function KidPlannerCanvasGated(props: KidPlannerCanvasProps) {
  return (
    <KidLocaleBoundary>
      <KidPlannerCanvasGatedInner {...props} />
    </KidLocaleBoundary>
  );
}

function KidPlannerCanvasGatedInner({ embedded = false, onExit }: KidPlannerCanvasProps) {
  const { t } = useTranslation(["live", "nav", "common"]);
  const {
    hasAdminSession,
    livePlannerQueueToday,
    liveMatrixAssets,
    liveKidViewSettings,
    status: liveStatus,
  } = useLiveState();

  // Defensive: AdminAuthGate guarantees a Supabase session, but LiveState may
  // still be hydrating on first render. Render nothing for a tick rather than
  // flashing an empty kid canvas.
  if (!embedded && !hasAdminSession) {
    return null;
  }

  return (
    <KidPlannerCanvasReady
      embedded={embedded}
      onExit={onExit}
      livePlannerQueueToday={livePlannerQueueToday}
      liveMatrixAssets={liveMatrixAssets}
      liveKidViewSettings={liveKidViewSettings}
      liveStatus={liveStatus}
      t={t}
    />
  );
}


/* ------------------------------------------------------------------ */
/* Inner ready-state canvas. Split out so the auth gate above can     */
/* short-circuit cleanly without violating rules-of-hooks.            */
/* ------------------------------------------------------------------ */
function KidPlannerCanvasReady({
  embedded,
  onExit,
  livePlannerQueueToday,
  liveMatrixAssets,
  liveKidViewSettings,
  liveStatus,
  t,
}: {
  embedded: boolean;
  onExit?: () => void;
  livePlannerQueueToday: PlannerQueueItem[] | null;
  liveMatrixAssets: ReturnType<typeof useLiveState>["liveMatrixAssets"];
  liveKidViewSettings: ReturnType<typeof useLiveState>["liveKidViewSettings"];
  liveStatus: ReturnType<typeof useLiveState>["status"];
  t: ReturnType<typeof useTranslation>["t"];
}) {
  /* ------------------------------------------------------------------ */
  /* Resolved settings + defaults                                       */
  /* ------------------------------------------------------------------ */
  const nightModeSettings = useMemo(
    () => ({
      id: "night-mode" as const,
      enabled: liveKidViewSettings?.nightModeSettings.enabled ?? DEFAULT_NIGHT_MODE_SETTINGS.enabled,
      enabledType:
        liveKidViewSettings?.nightModeSettings.enabledType ?? DEFAULT_NIGHT_MODE_SETTINGS.enabledType,
      wakeUpTime:
        liveKidViewSettings?.nightModeSettings.wakeUpTime ?? DEFAULT_NIGHT_MODE_SETTINGS.wakeUpTime,
      updatedAt: DEFAULT_NIGHT_MODE_SETTINGS.updatedAt,
    }),
    [liveKidViewSettings],
  );
  const safeSpaceFallback = DEFAULT_SAFE_SPACE_FALLBACK;
  const kidViewRoutineDisplay: KidViewRoutineDisplay =
    liveKidViewSettings?.kidViewRoutineDisplay ?? "unpack";
  /** Parent switched all timers off (today + future) — planned values stay in DB. */
  const timersDisabled = liveKidViewSettings?.timersDisabled ?? false;
  const upcomingCount = parseUpcomingCount(liveKidViewSettings?.upcomingCount ?? null);
  const applyTimerPolicy = useCallback(
    (items: PlannerQueueItem[]) =>
      timersDisabled
        ? items.map((item) => ({
            ...item,
            minDurationSeconds: effectiveMinDurationSeconds(item.minDurationSeconds, true),
          }))
        : items,
    [timersDisabled],
  );


  /* ------------------------------------------------------------------ */
  /* Image URL map — built directly from LiveState (no IDB / blob cache)*/
  /* ------------------------------------------------------------------ */
  // Flugmodus-Garantie: device copies of the active theme first, network link as fallback.
  const imageUrlByConcept = useOfflinePictures(liveMatrixAssets);

  /* Same idea for the choice screen: fetch the activity pictures into the
     browser cache while the day is on screen, so the first opening shows
     pictures instead of empty squares. Nothing is drawn here. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    for (const url of new Set(imageUrlByConcept.values())) {
      const preload = new window.Image();
      preload.decoding = "async";
      preload.src = url;
    }
  }, [imageUrlByConcept]);


  /* The active card is painted up to 460 CSS px wide — on a retina tablet that
     is ~1400 device px, far beyond the 256 px list thumbnail. Keep the raw
     storage path around so the card can mint one sharp copy on demand. */
  const storagePathByConcept = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of liveMatrixAssets ?? []) {
      const path = m.asset?.storagePath ?? (m as { fallbackStoragePath?: string | null }).fallbackStoragePath;
      if (!path) continue;
      if (m.conceptId) map.set(m.conceptId, path);
      if (m.conceptKey) map.set(m.conceptKey, path);
    }
    return map;
  }, [liveMatrixAssets]);


  /* ------------------------------------------------------------------ */
  /* The demo is a normal account: its rows are real, so the Kid View    */
  /* writes through the very same commands a paying family uses.         */
  /* ------------------------------------------------------------------ */
  const overlayQueueToday = useMemo(() => {
    if (livePlannerQueueToday == null) return livePlannerQueueToday;
    return filterOpenKidQueue(livePlannerQueueToday);
  }, [livePlannerQueueToday]);

  /* ------------------------------------------------------------------ */
  /* Planner state (visual reducer; not persisted client-side)          */
  /* ------------------------------------------------------------------ */
  const initialQueue = overlayQueueToday ?? [];
  const [plannerState, dispatchPlanner] = useReducer(
    plannerReducer,
    createPlannerState(
      applyTimerPolicy(shapeQueueForKidView(initialQueue, kidViewRoutineDisplay)),
      safeSpaceFallback,
    ),
  );
  const activeItem = getActiveItem(plannerState);
  const queuedItems = getQueuedItems(plannerState);
  const plannerStateRef = useRef(plannerState);
  useEffect(() => {
    plannerStateRef.current = plannerState;
  }, [plannerState]);

  /* The live plan is the parent's protocol of the day: whatever the child says
     while THIS card is open belongs underneath it. Publishing the id here keeps
     every talker call site untouched. */
  useEffect(() => {
    setActiveKidCardId(activeItem?.id ?? null);
    return () => setActiveKidCardId(null);
  }, [activeItem?.id]);

  /* ------------------------------------------------------------------ */
  /* Runtime UI state                                                   */
  /* ------------------------------------------------------------------ */
  const [now, setNow] = useState(() => Date.now());
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const activeCardRef = useRef<HTMLDivElement>(null);
  const unlockedChimeForItem = useRef<string | null>(null);
  const [slotGeometry, setSlotGeometry] = useState({ dropThreshold: 140, insertDistance: 300 });
  const [isDropZoneActive, setIsDropZoneActive] = useState(false);
  const [autoCompleting, setAutoCompleting] = useState(false);
  const [runtimePhase, setRuntimePhase] = useState<PlannerRuntimePhase>("hydrating");
  const [plannerEpoch, setPlannerEpoch] = useState(0);
  const [promotingItemId, setPromotingItemId] = useState<string | null>(null);
  const [isTimerUnlockedPulse, setIsTimerUnlockedPulse] = useState(false);
  const [localNight, setIsNightMode] = useState(false);
  // `/erleben` tour only: the stage may show the night screen as pure presentation
  // (no night state is written, nothing reaches the parents).
  useEffect(() => {
    if (!isExperienceEmbed()) return;
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { type?: string; night?: boolean } | null;
      if (d?.type === "elija-exp-night") setIsNightMode(Boolean(d.night));
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);
  const kidNight = useKidNightState();
  // Night = this device just put the child to bed, or the family night is
  // still running (survives reloads and the 3 a.m. rollover until released).
  // A paused or released night wins over this device's own bedtime tap.
  const isNightMode = localNight && !kidNight.paused ? true : kidNight.kidView === "night";
  const [nightCard, setNightCard] = useState<{ label: string; imageUrl: string | null } | null>(null);
  const [nightTalkOpen, setNightTalkOpen] = useState(false);
  const nightPictures = useNightActivityPictures(liveMatrixAssets);
  const nightModeAfterCompletion = useRef(false);
  const hasHydratedPlanner = useRef(false);
  const runtimePhaseRef = useRef<PlannerRuntimePhase>("hydrating");
  const wakeResetDoneForMinute = useRef<string | null>(null);
  const lastHydratedQueueSigRef = useRef<string | null>(null);
  const completionFinalizedRef = useRef(false);
  const pendingQueueMutationsRef = useRef<PendingQueueMutation[]>([]);
  const completionMutationRef = useRef(0);
  const completionIdempotencyKeys = useRef(new Map<string, string>());
  const flowIdempotencyKeys = useRef(new Map<string, string>());
  const prefersReducedMotion = useReducedMotion();
  const [completionFailed, setCompletionFailed] = useState(false);
  const [resetFeedback, setResetFeedback] = useState(false);
  /* Bumped every 30 min and by the reload button: re-reads Talker pictures,
     whose signed links would otherwise age out on an all-day kid view. */
  const [picturesEpoch, setPicturesEpoch] = useState(0);
  const [hardReloading, setHardReloading] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setPicturesEpoch((n) => n + 1), 30 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  useLayoutEffect(() => {
    const card = activeCardRef.current;
    const slot = dropZoneRef.current;
    if (!card || !slot) return;

    const measure = () => {
      const cardRect = card.getBoundingClientRect();
      const face = card.querySelector<HTMLElement>("[data-kid-card-face]");
      const faceRect = face?.getBoundingClientRect() ?? cardRect;
      const slotRect = slot.getBoundingClientRect();
      const { dropThreshold, insertDistance } = completionSlotGeometry({
        cardTop: cardRect.top,
        faceBottom: faceRect.bottom,
        slotTop: slotRect.top,
      });
      setSlotGeometry((current) =>
        current.dropThreshold === Math.round(dropThreshold) &&
        current.insertDistance === Math.round(insertDistance)
          ? current
          : {
              dropThreshold: Math.round(dropThreshold),
              insertDistance: Math.round(insertDistance),
            },
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    observer.observe(slot);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeItem?.id, plannerEpoch]);

  const visibleQueuedItems = useMemo(
    () =>
      limitUpcoming(
        queuedItems.filter((item) => item.id !== activeItem?.id && item.id !== promotingItemId),
        upcomingCount,
      ),
    [activeItem?.id, promotingItemId, queuedItems, upcomingCount],
  );
  const streakProtection = useStreakProtection();
  const streakProgress = guardProgress(streakProtection.enabled ? streakProtection.state.guardUntil ?? null : null, now);
  const timerProgress = Math.min(getTimerProgress(plannerState, now), streakProgress);
  const rawTimerLocked = isTimerLocked(plannerState, now) || streakProgress < 1;
  const isNightModeEnabled = nightModeSettings.enabled;
  const bedtimeFlags = useBedtimeConceptIds();
  const timerPieStyle = useMemo(
    () => ({
      background: `conic-gradient(from -90deg, var(--elija-timer) 0deg ${(1 - timerProgress) * 360}deg, var(--elija-timer-track) ${(1 - timerProgress) * 360}deg 360deg)`,
    }),
    [timerProgress],
  );

  /* ------------------------------------------------------------------ */
  /* Hydration / live updates                                           */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    runtimePhaseRef.current = runtimePhase;
  }, [runtimePhase]);

  // First hydrate (and any subsequent live queue update from Supabase).
  useEffect(() => {
    if (overlayQueueToday == null) return; // still loading
    // Cards finished offline stay finished until the server agrees.
    const offlineDone = idsForDay(readOutbox(), elijaDayKey())
      .filter((id) => !pendingQueueMutationsRef.current.some((m) => m.itemId === id))
      .map((itemId) => ({ kind: "complete" as const, itemId, expiresAt: Number.MAX_SAFE_INTEGER }));
    const reconciled = reconcilePendingQueue(
      overlayQueueToday,
      [...pendingQueueMutationsRef.current, ...offlineDone],
      Date.now(),
    );
    pendingQueueMutationsRef.current = reconciled.pending;
    const shaped = applyTimerPolicy(shapeQueueForKidView(reconciled.queue, kidViewRoutineDisplay));
    const sig = plannerQueueSignature(shaped);
    if (hasHydratedPlanner.current && lastHydratedQueueSigRef.current === sig) {
      // Identical content — skip re-dispatch to avoid AnimatePresence remount churn.
      return;
    }
    const prevActiveId = getActiveItem(plannerStateRef.current)?.id;
    const prevStartedAt = plannerStateRef.current.activeStartedAt;

    dispatchPlanner({
      type: "hydrate",
      queue: shaped,
      safeSpaceFallback,
      now: Date.now(),
      previousStartedAt: prevStartedAt,
      previousActiveItemId: prevActiveId,
    });
    lastHydratedQueueSigRef.current = sig;
    if (!hasHydratedPlanner.current) {
      hasHydratedPlanner.current = true;
      setRuntimePhase("idle");
    } else {
      const nextActiveId = shaped.find((it) => it.status !== "completed")?.id ?? null;
      if (nextActiveId !== prevActiveId) {
        setPlannerEpoch((epoch) => epoch + 1);
      }
    }
  }, [overlayQueueToday, kidViewRoutineDisplay, safeSpaceFallback, applyTimerPolicy]);

  // Tick `now` for the active timer.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, []);

  // Active-item transition cleanup.
  useEffect(() => {
    if (!hasHydratedPlanner.current) return;
    setRuntimePhase((phase) => {
      if (phase === "completing" || phase === "resetting") return phase;
      return isNightMode ? "night" : "idle";
    });
    setPromotingItemId(null);
    setIsDropZoneActive(false);
    nightModeAfterCompletion.current = false;
  }, [activeItem?.id, isNightMode]);

  // Timer-unlock chime + pulse.
  useEffect(() => {
    if (timerProgress < 1 || (activeItem?.minDurationSeconds ?? 0) <= 0) return;
    if (unlockedChimeForItem.current === activeItem?.id) return;
    unlockedChimeForItem.current = activeItem?.id ?? null;
    setIsTimerUnlockedPulse(true);
    playTimerUnlockChime();
  }, [activeItem?.id, activeItem?.minDurationSeconds, timerProgress]);

  /* ------------------------------------------------------------------ */
  /* Completion slot — peel → aim → insert. One fixed sound per forward  */
  /* step, silence on the way back, so it can never become a noise toy.  */
  /* ------------------------------------------------------------------ */
  const slotPhase: CompletionSlotPhase = resolveSlotPhase({
    dragging: runtimePhase === "dragging",
    nearSlot: isDropZoneActive,
    completing: runtimePhase === "completing",
  });
  const slotPhaseRef = useRef<CompletionSlotPhase>("closed");
  useEffect(() => {
    const sound = selectSlotSound(slotPhaseRef.current, slotPhase);
    slotPhaseRef.current = slotPhase;
    if (sound === "velcro") {
      playVelcroDrag();
      pulseElijaHaptics(8);
    } else if (sound === "latch") {
      playSlotOpen();
    }
    // "clack" is played by completeActive itself, together with the animation.
  }, [slotPhase]);


  /* ------------------------------------------------------------------ */
  /* Completion mutation — direct admin-auth server-fn, no outbox       */
  /* ------------------------------------------------------------------ */
  const completePlannedItem = useServerFn(completePlannedItemFn);

  /* ------------------------------------------------------------------ */
  /* Live analytics — fire-and-forget. Never throws into the UI.        */
  /* ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------ */
  /* Veto & Mitbestimmung — the child closes the card and picks instead.  */
  /* The catalogue is fetched lazily on first open so the calm start-up   */
  /* path stays a single round-trip.                                     */
  /* ------------------------------------------------------------------ */
  const {
    refresh: refreshLiveState,
    familyId: liveFamilyId,
    activeSymbolSetId,
  } = useLiveState();
  const wishPromises = useWishPromises(liveFamilyId);
  const bearSay = useBearSay();
  const promiseChat = usePromiseChat();
  /* A promised wish asked again → joy sentence + bear confirms + the promise opens
     big. No new parent message, so the parent chat does not fill with repeats. */
  const answerPromisedWish = (wish: { conceptId?: string | null; label: string }): boolean => {
    const now = Date.now();
    const today = berlinDay(now);
    const p = promiseForWish(wishPromises.list, wish, now, today);
    if (!p) {
      // Macht Pause → joy / rest sentence, the bear names the reason, the calm card comes back.
      const pause = pauseForWish(wishPromises.list, wish, today);
      if (pause) {
        const joy = pauseTalkerLine(pause);
        bearSay(joy.key, joy.vars, "talker");
        const line = pauseBearLine(pause);
        bearSay(line.key, line.vars, "bear", { queue: true });
        openWishAnswerView(pause);
        return true;
      }
      // Declined today with an alternative → child's sentence, the bear repeats it, the card stays until X.
      const r = replacedWishToday(wishPromises.list, wish, today);
      if (!r) return false;
      bearSay("live:promise.wantAgain", { label: r.label }, "talker");
      const again = gentleNoLine(r, wishPromises.list, today);
      bearSay(again.key, again.vars, "bear", { queue: true });
      openWishAnswerView(r);
      return true;
    }
    const joy = anticipationLine(p, now, today);
    bearSay(joy.key, joy.vars, "talker");
    const line = bearLineFor(p, now, today);
    bearSay(line.key, line.vars, "bear", { queue: true });
    promiseChat(p, joy, line, activeItem?.id ?? null);
    openPromiseView(p.id);
    return true;
  };
  const promiseBadgeFor = (conceptId: string, conceptKey?: string | null, label?: string) => {
    const now = Date.now();
    const today = berlinDay(now);
    const ids = new Set([conceptId, conceptKey].filter(Boolean) as string[]);
    const norm = (s: string) => s.trim().toLowerCase();
    const name = label ?? "\u0000";
    const p = visiblePromises(wishPromises.list, now, today).find(
      (x) => (!!x.conceptId && ids.has(x.conceptId)) || (!!label && norm(x.label) === norm(label)),
    );
    if (p) return <WishStatusBadge kind={p.kind === "timer" ? "timer" : "day"} />;
    for (const id of ids) {
      if (pauseForWish(wishPromises.list, { conceptId: id, label: name }, today)) return <WishStatusBadge kind="pause" />;
    }
    for (const id of ids) {
      if (replacedWishToday(wishPromises.list, { conceptId: id, label: name }, today)) return <WishStatusBadge kind="replace" />;
    }
    return null;
  };
  const fetchChoiceCatalogue = useServerFn(getChildChoiceCatalogueFn);
  const applyChildVeto = useServerFn(applyChildVetoFn);
  const delayCurrentActivity = useServerFn(delayCurrentActivityFn);
  /* The child's own button: sentence + picture come from the family settings. */
  const parentButton = resolveParentButton(
    liveKidViewSettings?.parentButton ?? null,
    i18n.language?.startsWith("en") ? "en" : "de",
  );
  /* ------------------------------------------------------------------ */
  /* Picture-style switcher — the child may change the theme themselves.  */
  /* Options are fetched lazily on mount (cheap) so the palette button    */
  /* only appears when there is a real choice for TODAY's plan.           */
  /* ------------------------------------------------------------------ */
  const themeSwitcherEnabled = liveKidViewSettings?.themeSwitcherEnabled ?? false;
  const listKidThemes = useServerFn(listKidThemeOptionsRpc);
  const activateKidTheme = useServerFn(activateKidThemeRpc);
  const [themeOpen, setThemeOpen] = useState(false);
  const [themeBusy, setThemeBusy] = useState(false);
  const [themeTiles, setThemeTiles] = useState<KidThemeTile[]>([]);
  const [themeTilesConceptKey, setThemeTilesConceptKey] = useState<string | null>(null);
  const [themeTilesLoading, setThemeTilesLoading] = useState(false);
  const activeConceptKey = useMemo(() => {
    // No open card (empty / finished day, pause fallback) → the big card is
    // "Kurze Pause", so the tiles must show the safe-space picture.
    if (!activeItem) return "safe-space";
    const assets = liveMatrixAssets ?? [];
    const m =
      assets.find((a) => a.conceptId === activeItem.conceptId) ??
      assets.find((a) => a.conceptKey === activeItem.conceptId);
    return m?.conceptKey ?? activeItem.conceptId ?? "safe-space";
  }, [activeItem, liveMatrixAssets]);
  /*
   * Fetch against the card that is big RIGHT NOW. The loaded concept key is
   * tracked separately so the drawer can show skeletons instead of stale art.
   */
  const [themeRetryTick, setThemeRetryTick] = useState(0);
  useEffect(() => {
    // Re-ask when the device comes back online / to the foreground, so a
    // failed fetch after wake-up never hides the button for hours.
    const bump = () => {
      if (document.visibilityState === "visible") setThemeRetryTick((n) => n + 1);
    };
    window.addEventListener("online", bump);
    document.addEventListener("visibilitychange", bump);
    return () => {
      window.removeEventListener("online", bump);
      document.removeEventListener("visibilitychange", bump);
    };
  }, []);
  useEffect(() => {
    if (!themeSwitcherEnabled) {
      setThemeTiles([]);
      setThemeTilesConceptKey(null);
      setThemeTilesLoading(false);
      return;
    }
    let cancelled = false;
    let timer: number | undefined;
    const delays = [2_000, 5_000, 15_000, 30_000];
    setThemeTilesLoading(true);
    const attempt = async (n: number) => {
      try {
        const accessToken = await getFreshAccessToken();
        if (cancelled) return;
        if (!accessToken) throw new Error("no-token");
        const result = (await listKidThemes({
          data: { accessToken, activeConceptKey },
        })) as {
          options: KidThemeTile[];
        };
        if (!cancelled) {
          setThemeTiles(result?.options ?? []);
          setThemeTilesConceptKey(activeConceptKey);
          setThemeTilesLoading(false);
        }
      } catch {
        // Keep the last known tiles (button stays) and retry quietly.
        if (cancelled) return;
        if (n < delays.length) {
          timer = window.setTimeout(() => void attempt(n + 1), delays[n]);
        } else {
          setThemeTilesLoading(false);
        }
      }
    };
    void attempt(0);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [themeSwitcherEnabled, listKidThemes, activeConceptKey, themeRetryTick]);
  // Offline only the active theme is on the device: the palette steps aside.
  const deviceOnline = useIsOnline();
  const themeSwitcherVisible = deviceOnline && kidThemeSwitcherVisible({
    enabled: themeSwitcherEnabled,
    options: themeTiles.map((tile) => ({
      setId: tile.setId,
      name: tile.name,
      coverage: 1,
      eligible: true,
    })),
  });

  const [themePendingSetId, setThemePendingSetId] = useState<string | null>(null);
  const pickKidTheme = useCallback(
    async (setId: string) => {
      setThemeBusy(true);
      setThemePendingSetId(setId);
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        await activateKidTheme({ data: { accessToken, setId } });
        clearSymbolImageVariantCache();
        setThemeTiles((prev) =>
          prev.map((tile) => ({ ...tile, isActive: tile.setId === setId })),
        );
        void publishSymbolsChanged(liveFamilyId);
        await refreshLiveState();
        setThemeOpen(false);
      } finally {
        setThemeBusy(false);
        setThemePendingSetId(null);
      }
    },
    [activateKidTheme, refreshLiveState, liveFamilyId],
  );

  /* The bear's voice. Cached clips only — playback is free and offline. */
  /* Pro mode (adult edits the day): declared here because it silences the bear. */
  const [adultMode, setAdultMode] = useState(false);
  const adultModeRef = useRef(false);
  adultModeRef.current = adultMode;
  /* A promise whose activity is the "now" card is fulfilled — close it once. */
  const fulfilledSentRef = useRef(new Set<string>());
  useEffect(() => {
    if (adultMode) return;
    for (const p of promisesFulfilledByNow(wishPromises.list, activeItem, berlinDay(Date.now()))) {
      if (fulfilledSentRef.current.has(p.id)) continue;
      fulfilledSentRef.current.add(p.id);
      void wishPromises.update(p.id, { status: "done" });
    }
  }, [activeItem, adultMode, wishPromises]);
  // A promise whose planned card is in the visible queue rides on that card
  // (hourglass badge); only the others stay in the strip.
  const [isPhoneQueue, setIsPhoneQueue] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsPhoneQueue(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const linkedPromiseByItem = useMemo(() => {
    const m = new Map<string, WishPromise>();
    // Phones only render the first two queue cards; a promise on a hidden card stays in the strip.
    const shown = isPhoneQueue ? visibleQueuedItems.slice(0, 2) : visibleQueuedItems;
    const visibleIds = new Set(shown.map((i) => i.id));
    const promises = visiblePromises(wishPromises.list, Date.now(), berlinDay(Date.now())).filter((p) => p.kind === "timer");
    for (const p of promises) if (p.plannedItemId && visibleIds.has(p.plannedItemId)) m.set(p.plannedItemId, p);
    // Talker/chat hourglasses without a card id ride on the first open card of the same activity.
    for (const p of promises) {
      if (p.plannedItemId || !p.conceptId) continue;
      const card = shown.find((i) => i.conceptId === p.conceptId && !m.has(i.id));
      if (card) m.set(card.id, p);
    }
    return m;
  }, [wishPromises.list, visibleQueuedItems, isPhoneQueue]);
  const hiddenPromiseIds = useMemo(() => new Set([...linkedPromiseByItem.values()].map((p) => p.id)), [linkedPromiseByItem]);
  const hasPromiseCard = !adultMode && visiblePromises(wishPromises.list, Date.now(), berlinDay(Date.now())).some((p) => !hiddenPromiseIds.has(p.id));
  const quietNight = nightQuietAudio({ nightActive: kidNight.active || isNightMode, paused: kidNight.paused, adultMode, voiceEnabled: true });
  const voice = useElijaVoice({ suppressed: adultMode, bearSilent: quietNight.bearSilent });
  const bearPresence = useBearPresence();
  const [bearPresenceOpen, setBearPresenceOpen] = useState(false);
  const isDemoShell = useDemoMode();
  const exitDemo = useExitDemo();
  /* Parent → child: bear announcements and voice messages from Live. */
  const parentTalk = useParentTalkReceiver(
    liveFamilyId ?? null,
    voice,
    liveKidViewSettings?.parentTalkTap,
    adultMode,
  );
  /* The speaker button mutes the tactile sounds as well — one switch for
     "quiet please", never two. Pro mode mutes only while it lasts. */
  useEffect(() => {
    setElijaAudioMuted(quietNight.tactileMuted || !voice.enabled);
  }, [quietNight.tactileMuted, voice.enabled]);
  /* Night (asleep or paused): talker at half volume, released at morning. */
  useEffect(() => {
    setElijaSpeechVolumeCap(quietNight.speechCap);
    return () => setElijaSpeechVolumeCap(1);
  }, [quietNight.speechCap]);

  const [choiceOpen, setChoiceOpen] = useState(false);
  const [choicePurpose, setChoicePurpose] = useState<"replace" | "flow">("replace");
  /** The talker: the child's own sentences, opened by the bear button. */
  const [talkOpen, setTalkOpen] = useState(false);
  const [pauseTalkOpen, setPauseTalkOpen] = useState(false);
  // Curated pictures for the speaking board: fetched as soon as the kid view
  // stands (family override → founder standard → pictogram, resolved
  // server-side), so opening the talker never shows icons before pictures.
  const [talkPictures, setTalkPictures] = useState<Record<string, { url: string; altText: string }>>({});
  /** False until we know whether a place has a picture — avoids glyph flicker. */
  const [talkPicturesKnown, setTalkPicturesKnown] = useState(false);
  useEffect(() => {
    const refresh = () => setPicturesEpoch((value) => value + 1);
    window.addEventListener("elija:talk-studio-changed", refresh);
    return () => window.removeEventListener("elija:talk-studio-changed", refresh);
  }, []);

  // Food, people and topic come from the family's own lists.
  const [talkDynamic, setTalkDynamic] = useState<
    Partial<Record<"food" | "people" | "topic", Array<{ key: string; label: string; slotKey: string }>>>
  >({});
  /**
   * The family's own formulation per place. The child must READ what the talker
   * SPEAKS, so the same map also feeds the spoken text.
   */
  const [talkWordings, setTalkWordings] = useState<Record<string, string>>({});
  const talkBoard = useTalkBoardPrefs({
    failedMessage: t("live:adultMode.failed", { defaultValue: "Hat nicht geklappt. Bitte noch einmal." }),
  });
  const talkSlotPrefs = talkBoard.slotPrefs;
  const talkCustomTiles = talkBoard.customTiles;
  const fetchTalkWordings = useServerFn(getTalkWordingMapFn);
  const fetchTalkSymbols = useServerFn(getTalkSymbolMapFn);
  const fetchTalkDynamic = useServerFn(getTalkDynamicTilesFn);
  const logFoodTap = useServerFn(logTalkFoodTapFn);
  // Pictures load before the board opens, and re-resolve whenever the shared
  // active theme changes. Existing art stays visible until the replacement map
  // is complete, so a live switch never flashes glyphs or a half-switched set.
  useEffect(() => {
    let cancelled = false;
    // Offline / failed read: the last talker pictures from the device.
    const restore = async () => {
      const local = await restoreTalkPictures();
      if (!cancelled && local && Object.keys(local).length > 0) setTalkPictures((cur) => (Object.keys(cur).length > 0 ? cur : local));
    };
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken || cancelled) { await restore(); if (!cancelled) setTalkPicturesKnown(true); return; }
      try {
        const result = (await fetchTalkSymbols({ data: { accessToken } })) as unknown as {
          pictures?: Record<string, { url: string; altText: string }>;
        };
        // A missing picture is not an error: the board falls back to pictograms.
        const pictures = result?.pictures ?? {};
        if (!cancelled) setTalkPictures(pictures);
        void storeTalkPictures(pictures);
        /* Fetch the pictures themselves into the browser cache right away, so
           the first opening of the speaking surface shows them at once instead
           of an empty square that fills in a moment later. Nothing is drawn. */
        if (typeof window !== "undefined") {
          /* Two waves: main areas + food first (what the child taps first),
             everything else once the browser is idle — a weak connection is
             never clogged by a hundred parallel downloads. */
          const entries = Object.entries(pictures).filter(([, p]) => Boolean(p?.url));
          const first = (key: string) => key.startsWith("area.") || key.startsWith("talk.food.");
          const load = (list: Array<[string, { url: string }]>) => {
            for (const [, picture] of list) {
              const preload = new window.Image();
              preload.decoding = "async";
              preload.src = picture.url;
            }
          };
          load(entries.filter(([key]) => first(key)));
          const rest = entries.filter(([key]) => !first(key));
          const idle = (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
          if (idle) idle(() => { if (!cancelled) load(rest); });
          else setTimeout(() => { if (!cancelled) load(rest); }, 1200);
        }

      } catch {
        /* stay silent — the speaking surface must never break */
        await restore();
      } finally {
        // Either way we now KNOW what exists, so pictograms may step in.
        if (!cancelled) setTalkPicturesKnown(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchTalkSymbols, activeSymbolSetId, liveKidViewSettings?.talkThemeSetId, picturesEpoch, talkSlotPrefs]);
  // Read-only: the family's own sentences. Never records, so this is safe in
  // the public demo too.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken || cancelled) {
        const local = restoreTalkWordings(i18n.language?.startsWith("en") ? "en" : "de");
        if (!cancelled && local) setTalkWordings(local);
        return;
      }
      try {
        const result = (await fetchTalkWordings({
          data: { accessToken, locale: i18n.language?.startsWith("en") ? "en" : "de" },
        })) as unknown as { wordings?: Record<string, string> };
        if (!cancelled) setTalkWordings(result?.wordings ?? {});
        storeTalkWordings(i18n.language?.startsWith("en") ? "en" : "de", result?.wordings ?? {});
      } catch {
        const local = restoreTalkWordings(i18n.language?.startsWith("en") ? "en" : "de");
        if (!cancelled && local) setTalkWordings(local);
        /* the fixed sentence stays as the fallback */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchTalkWordings, i18n.language, talkSlotPrefs, picturesEpoch]);

  /* Hidden / reordered places and the family's own sentences. Read-only, so the
     public demo may load it too. */


  /* Focus Mode — presentation only: the card zooms, plan chrome steps back,
     activity-scoped sentences appear. Never touches the plan. */
  const { opened: focusOpen, setOpened: setFocusOpen } = useKidFocusState(isNightMode);
  const [focusEditKey, setFocusEditKey] = useState<string | null>(null);
  /* Focus talker lives in a drawer behind one calm pill (night-mode principle). */
  const [focusTalkOpen, setFocusTalkOpen] = useState(false);
  useEffect(() => { if (!focusOpen) setFocusTalkOpen(false); }, [focusOpen]);
  /* Phone Focus: the page scrolls; once the sentences move up, the picture
     docks as a small sticky header (hysteresis avoids jitter). */
  const [focusCompact, setFocusCompact] = useState(false);
  const onFocusScroll = useCallback((e: React.UIEvent<HTMLElement>) => {
    const y = e.currentTarget.scrollTop;
    setFocusCompact((c) => (c ? y > 4 : y > 40));
  }, []);
  const focusShown = focusOpen;
  const focusLayout = focusShown;
  const focusConceptKey = useMemo(() => {
    // No open card (empty / finished day, pause fallback) → the big card is
    // "Kurze Pause", so the tiles must show the safe-space picture.
    if (!activeItem) return "safe-space";
    const assets = liveMatrixAssets ?? [];
    const m =
      assets.find((a) => a.conceptId === activeItem.conceptId) ??
      assets.find((a) => a.conceptKey === activeItem.conceptId);
    return m?.conceptKey ?? activeItem.conceptId ?? "safe-space";
  }, [activeItem, liveMatrixAssets]);
  const focusLinks = useFocusPhraseLinks(liveFamilyId, focusConceptKey, t("live:focus.failed"));
  const focusIcon = useConceptFocusIcon(liveFamilyId, activeItem?.conceptId ?? null);
  const focusKeys = useMemo(() => resolveFocusPhrases(focusConceptKey, focusLinks.rows), [focusConceptKey, focusLinks.rows]);
  /* Wishes the child spoke in Focus Mode; when the parent queues one next, the
     child sees a small "Danach" — read-only, the plan is never changed here. */
  const [focusSpokenWishes, setFocusSpokenWishes] = useState<string[]>([]);
  const focusNextWish = useMemo(() => {
    const next = queuedItems[0];
    const norm = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();
    return next && focusSpokenWishes.includes(norm(next.label)) ? next : null;
  }, [queuedItems, focusSpokenWishes]);
  const focusLocale = (liveKidViewSettings?.kidLocale === "en" ? "en" : "de") as "de" | "en";
  const focusSources = useMemo(
    () => ({
      locale: focusLocale, wordings: talkWordings, foodTiles: talkDynamic.food, customKeys: talkCustomTiles.map((c) => c.slotKey),
      wishes: (liveMatrixAssets ?? []).map((m) => ({ conceptKey: m.conceptKey, label: m.label, glyph: m.glyph, imageUrl: m.asset?.signedUrl ?? null })),
    }),
    [focusLocale, talkWordings, talkDynamic.food, talkCustomTiles, liveMatrixAssets],
  );


  const [talkDynamicFailed, setTalkDynamicFailed] = useState(false);
  useEffect(() => {

    let cancelled = false;
    void (async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken || cancelled) return;
      try {
        const result = (await fetchTalkDynamic({ data: { accessToken } })) as unknown as Partial<
          Record<"food" | "people" | "topic", Array<{ key: string; label: string; slotKey: string }>>
        >;
        if (!cancelled) {
          setTalkDynamic(result ?? {});
          setTalkDynamicFailed(false);
        }
      } catch (err) {
        // The child gets a calm sentence, we get the reason in the log.
        console.error("[talk] dynamic-tiles-failed", err instanceof Error ? err.message : err);
        if (!cancelled) setTalkDynamicFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchTalkDynamic, talkSlotPrefs, picturesEpoch]);
  const [choiceBusy, setChoiceBusy] = useState(false);
  const [choiceCatalogueLoading, setChoiceCatalogueLoading] = useState(false);
  /** A veto that did not reach the server: keep the chooser open, stay calm. */
  const [choiceFailed, setChoiceFailed] = useState(false);
  const [choiceCatalogue, setChoiceCatalogue] = useState<{
    concepts: Array<{
      id: string;
      label: string;
      tags: string[];
      childChoiceReleased: boolean | null;
      flowChoiceReleased?: boolean | null;
      registryFlowDefault?: boolean | null;
      childChoiceMode?: "free_choice" | "flexible" | "fixed_anchor" | null;
      registryDefaultMode?: "free_choice" | "flexible" | "fixed_anchor" | null;
      registryDefault?: boolean | null;
      energyDelta?: number | null;
      minDurationSeconds?: number;
      estimatedDurationMinutes?: number | null;
    }>;
    stats: Array<{ activityConceptId: string; chosenCount: number; vetoCount: number }>;
    coverByTag?: Record<string, string | null>;
    coverModeByTag?: Record<string, string>;
    labelByTag?: Record<string, string>;
    hiddenTags?: string[];
  } | null>(null);
  const insertChildFlow = useServerFn(insertChildFlowFn);

  /* ------------------------------------------------------------------ */
  /* Spoonfeeding — micro-steps ("Zeig mir wie").                        */
  /* Loaded once per session: a handful of tiny rows, so the child never  */
  /* waits and the overlay works offline like the pictures do.           */
  /* ------------------------------------------------------------------ */
  const fetchMicroSteps = useServerFn(getKidMicroStepsFn);
  const [microSteps, setMicroSteps] = useState<{
    stepsByConceptKey: Record<
      string,
      Array<{ id: string; conceptKey: string; label: string; seconds: number | null }>
    >;
    modeByConceptKey: Record<
      string,
      { mode: string; seconds: number | null; handsOff: boolean }
    >;
  } | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        const result = (await fetchMicroSteps({ data: { accessToken } })) as unknown as {
          stepsByConceptKey: Record<
            string,
            Array<{ id: string; conceptKey: string; label: string; seconds: number | null }>
          >;
          modeByConceptKey: Record<
            string,
            { mode: string; seconds: number | null; handsOff: boolean }
          >;
        };
        if (!cancelled) setMicroSteps(result);
      } catch {
        /* no steps is a valid state — the child simply sees the activity */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchMicroSteps]);

  const activeSteps = useMemo(
    () => (activeItem ? (microSteps?.stepsByConceptKey[activeItem.conceptId] ?? []) : []),
    [activeItem, microSteps],
  );
  const activeStepVisibility = useMemo(
    () =>
      stepVisibility({
        mode: (microSteps?.modeByConceptKey[activeItem?.conceptId ?? ""]?.mode ?? "off") as
          | "off"
          | "on_request"
          | "always",
        stepCount: activeSteps.length,
      }),
    [activeItem?.conceptId, activeSteps.length, microSteps],
  );
  const activeChildChoiceMode = resolveChildChoiceMode({
    childChoiceMode: activeItem?.childChoiceMode,
  });

  // "Always" means the steps belong to the activity: they open with it, once.
  const autoOpenedForItem = useRef<string | null>(null);
  useEffect(() => {
    if (activeStepVisibility !== "auto" || !activeItem?.id) return;
    if (autoOpenedForItem.current === activeItem.id) return;
    autoOpenedForItem.current = activeItem.id;
    setStepsOpen(true);
  }, [activeStepVisibility, activeItem?.id]);

  // The bear can name the steps too — same clip pack as the cards.
  useEffect(() => {
    if (!voice.enabled || !voice.ready || activeSteps.length === 0) return;
    void voice.ensureLabels(activeSteps.map((step) => step.label));
  }, [activeSteps, voice]);

  const openChoiceDrawer = useCallback(async (purpose: "replace" | "flow" = "replace") => {
    if (purpose === "replace" && !canOpenChoiceDrawerForMode(activeChildChoiceMode)) return;
    setChoicePurpose(purpose);
    setChoiceOpen(true);
    // Replacement is a veto. Flow preserves the card and therefore never says
    // that the child refused it.
    if (purpose === "replace" && activeItem?.label) {
      void voice.speakChildIntent("refuse", activeItem.label, false);
    }
    if (choiceCatalogue) return;
    setChoiceCatalogueLoading(true);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const result = (await fetchChoiceCatalogue({ data: { accessToken } })) as unknown as {
        concepts: Array<{
          id: string;
          label: string;
          tags: string[];
          childChoiceReleased: boolean | null;
          flowChoiceReleased?: boolean | null;
          registryFlowDefault?: boolean | null;
          childChoiceMode?: "free_choice" | "flexible" | "fixed_anchor" | null;
          registryDefaultMode?: "free_choice" | "flexible" | "fixed_anchor" | null;
          registryDefault?: boolean | null;
          energyDelta?: number | null;
          minDurationSeconds?: number;
          estimatedDurationMinutes?: number | null;
        }>;
        stats: Array<{ activityConceptId: string; chosenCount: number; vetoCount: number }>;
        coverByTag?: Record<string, string | null>;
        coverModeByTag?: Record<string, string>;
        labelByTag?: Record<string, string>;
        hiddenTags?: string[];
      };
      setChoiceCatalogue({
        concepts: result.concepts,
        stats: result.stats,
        coverByTag: result.coverByTag,
        coverModeByTag: result.coverModeByTag,
        labelByTag: result.labelByTag,
        hiddenTags: result.hiddenTags,
      });
    } catch {
      /* silent — the child must never meet an error screen; offline: device copy */
      const copy = liveFamilyId ? readDeviceCopy<NonNullable<typeof choiceCatalogue>>("choiceCatalogue", liveFamilyId) : null;
      if (copy) setChoiceCatalogue(copy);
    } finally {
      setChoiceCatalogueLoading(false);
    }
  }, [activeItem?.label, activeChildChoiceMode, choiceCatalogue, fetchChoiceCatalogue, voice]);

  /* ------------------------------------------------------------------ */
  /* Adult mode — a caregiver edits today's plan right here.            */
  /* Hold the bear 2s to enter; 3 min without touch or a reload leaves.  */
  /* Writes reuse the parent live planner actions; never a veto.        */
  /* ------------------------------------------------------------------ */
  // Pro mode: a caregiver may always complete — lock and timer never block.
  // A 4-second hold on lock or timer lifts it for this one card.
  const [unlockedByHold, setUnlockedByHold] = useState<{ itemId: string; kind: "timer" | "lock" }[]>([]);
  const heldOpen = (kind: "timer" | "lock") =>
    Boolean(activeItem && unlockedByHold.some((u) => u.itemId === activeItem.id && u.kind === kind));
  const timerLocked = !adultMode && rawTimerLocked && !heldOpen("timer");
  const activeLocked = !adultMode && Boolean(activeItem?.isLocked) && !heldOpen("lock");
  const [adultAddOpen, setAdultAddOpen] = useState(false);
  const adultLastTouchRef = useRef(0);
  const adultInsertQueueRef = useRef(createSerialInsertQueue());
  const adultLastInsertedRef = useRef<{ id: string; at: number } | null>(null);
  const addPlannedItem = useServerFn(addPlannedItemFn);
  const removePlannedItem = useServerFn(removePlannedItemFn);

  /* Pro edits write straight to the server (no outbox, by design): offline
     the hold shows a grey ring and "Offline · Plan geschützt" instead. */
  const [proOfflineHint, setProOfflineHint] = useState(false);
  const toggleAdultMode = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setAdultMode(false);
      setProOfflineHint(true);
      window.setTimeout(() => setProOfflineHint(false), 3000);
      return;
    }
    adultLastTouchRef.current = Date.now();
    setAdultMode((on) => !on);
    setAdultAddOpen(false);
  }, []);
  /* Hold a talker header picture 2s: Pro starts right where the adult is. */
  const enterAdultMode = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setProOfflineHint(true);
      window.setTimeout(() => setProOfflineHint(false), 3000);
      return;
    }
    adultLastTouchRef.current = Date.now();
    setAdultMode(true);
  }, []);

  useEffect(() => {
    if (!adultMode) return;
    const touch = () => {
      adultLastTouchRef.current = Date.now();
    };
    window.addEventListener("pointerdown", touch, true);
    window.addEventListener("keydown", touch, true);
    const id = window.setInterval(() => {
      if (isAdultModeExpired(adultLastTouchRef.current, Date.now())) {
        setAdultMode(false);
        setAdultAddOpen(false);
      }
    }, 5000);
    return () => {
      window.removeEventListener("pointerdown", touch, true);
      window.removeEventListener("keydown", touch, true);
      window.clearInterval(id);
    };
  }, [adultMode]);

  // Kid view shows routine steps flat; Pro mode still names their routine.
  const routineNameByStep = useMemo(() => {
    const raw = overlayQueueToday ?? [];
    const labels = new Map(raw.map((r) => [r.id, r.label]));
    const out = new Map<string, string>();
    for (const r of raw) if (r.parentItemId) out.set(r.id, labels.get(r.parentItemId) ?? "");
    return out;
  }, [overlayQueueToday]);

  const adultClosedParentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of queuedItems as Array<{ id: string; completedAt?: string | null; childVetoedAt?: string | null }>) {
      if (item.completedAt || item.childVetoedAt) ids.add(item.id);
    }
    return ids;
  }, [queuedItems]);

  const serverAdultQueueItems = useMemo(
    () =>
      queuedItems
        .filter((item) => item.id !== activeItem?.id && !item.parentItemId)
        .map((item) => ({
          id: item.id,
          label: item.label,
          conceptId: item.conceptId,
          symbol: typeof item.symbol === "string" ? item.symbol : undefined,
          routineName: routineNameByStep.get(item.id) || null,
          routineOrigin: item.routineOrigin,
          locked: isAdultItemLocked(item as Parameters<typeof isAdultItemLocked>[0], adultClosedParentIds),
        })),
    [activeItem?.id, adultClosedParentIds, queuedItems, routineNameByStep],
  );

  // Pro-mode feedback: every tap shows a spinner at once; the optimistic state
  // is dropped as soon as realtime delivers the real row (or the call fails).
  const [adultRemoving, setAdultRemoving] = useState<ReadonlySet<string>>(() => new Set());
  const [adultRemoved, setAdultRemoved] = useState<ReadonlySet<string>>(() => new Set());
  const [adultPendingInserts, setAdultPendingInserts] = useState<
    Array<{ key: string; conceptId: string; label: string; resultId: string | null }>
  >([]);
  const [adultMoveOrder, setAdultMoveOrder] = useState<{ ids: string[]; movingId: string } | null>(null);
  const adultFailed = useCallback(() => {
    toast.error(t("live:adultMode.failed", { defaultValue: "Hat nicht geklappt. Bitte noch einmal." }));
  }, [t]);

  useEffect(() => {
    const present = new Set(queuedItems.map((item) => item.id));
    setAdultRemoved((prev) => {
      const next = new Set([...prev].filter((id) => present.has(id)));
      return next.size === prev.size ? prev : next;
    });
    setAdultPendingInserts((prev) => {
      const next = prev.filter((p) => !(p.resultId && present.has(p.resultId)));
      return next.length === prev.length ? prev : next;
    });
    setAdultMoveOrder((prev) => {
      if (!prev) return prev;
      const order = serverAdultQueueItems.map((i) => i.id).join("|");
      return order === prev.ids.join("|") ? null : prev;
    });
  }, [queuedItems, serverAdultQueueItems]);

  const adultQueueItems = useMemo(() => {
    let list = serverAdultQueueItems.filter((item) => !adultRemoved.has(item.id));
    if (adultMoveOrder) {
      const byId = new Map(list.map((i) => [i.id, i]));
      const ordered = adultMoveOrder.ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
      list = [...ordered, ...list.filter((i) => !adultMoveOrder.ids.includes(i.id))];
    }
    return list;
  }, [adultMoveOrder, adultRemoved, serverAdultQueueItems]);

  const adultBusyIds = useMemo(() => {
    const ids = new Set(adultRemoving);
    if (adultMoveOrder) ids.add(adultMoveOrder.movingId);
    return ids;
  }, [adultMoveOrder, adultRemoving]);

  const ensureChoiceCatalogue = useCallback(async (force = false) => {
    if (choiceCatalogue && !force) return;
    setChoiceCatalogueLoading(true);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return;
      const result = await fetchChoiceCatalogue({ data: { accessToken } });
      setChoiceCatalogue(result as unknown as Parameters<typeof setChoiceCatalogue>[0]);
    } catch {
      /* calm: offline uses the device copy, else the drawer shows its empty state */
      const copy = liveFamilyId ? readDeviceCopy<NonNullable<typeof choiceCatalogue>>("choiceCatalogue", liveFamilyId) : null;
      if (copy) setChoiceCatalogue(copy);
    } finally {
      setChoiceCatalogueLoading(false);
    }
  }, [choiceCatalogue, fetchChoiceCatalogue, liveFamilyId]);

  // Flugmodus-Garantie: the "Ich möchte" catalogue is kept on the device and
  // loaded ahead of the first tap, so wishes work without network.
  useEffect(() => {
    if (choiceCatalogue && liveFamilyId) storeDeviceCopy("choiceCatalogue", liveFamilyId, choiceCatalogue);
  }, [choiceCatalogue, liveFamilyId]);
  useEffect(() => {
    if (!liveFamilyId || choiceCatalogue) return;
    const copy = readDeviceCopy<NonNullable<typeof choiceCatalogue>>("choiceCatalogue", liveFamilyId);
    if (copy) setChoiceCatalogue(copy);
    if (typeof navigator === "undefined" || navigator.onLine !== false) {
      const t = window.setTimeout(() => { void ensureChoiceCatalogue(Boolean(copy)); }, 4000);
      return () => window.clearTimeout(t);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveFamilyId]);

  const openAdultAdd = useCallback(() => {
    playControlTap();
    setAdultAddOpen(true);
    void ensureChoiceCatalogue();
  }, [ensureChoiceCatalogue]);

  const adultInsertConcept = useCallback(
    (concept: {
      id: string;
      label: string;
      minDurationSeconds?: number | null;
      estimatedDurationMinutes?: number | null;
    }) => {
      const conceptId = concept.id;
      setAdultAddOpen(false);
      // Newest insert is always the FIRST card after Now: anchor before the
      // previous insert while realtime may not have delivered it yet.
      const recent = adultLastInsertedRef.current;
      const firstQueued = serverAdultQueueItems[0]?.id ?? null;
      const pendingKey = `${conceptId}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      // Newest tap shows first, matching where the row will land.
      setAdultPendingInserts((prev) => [
        { key: pendingKey, conceptId: concept.id, label: concept.label, resultId: null },
        ...prev,
      ]);
      const dropPending = () =>
        setAdultPendingInserts((prev) => prev.filter((p) => p.key !== pendingKey));
      void adultInsertQueueRef.current(async () => {
        const beforeItemId =
          recent && Date.now() - recent.at < 15_000 ? recent.id : firstQueued;
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("no-session");
        const result = (await addPlannedItem({
          data: {
            accessToken,
            planDate: elijaDayKey(),
            conceptKey: concept.id,
            label: concept.label,
            minDurationSeconds: concept.minDurationSeconds ?? 0,
            estimatedDurationMinutes: concept.estimatedDurationMinutes ?? null,
            ...(beforeItemId ? { beforeItemId } : {}),
          },
        })) as { plannedDayItemId?: string } | null;
        const newId = result?.plannedDayItemId ?? null;
        if (newId) {
          adultLastInsertedRef.current = { id: newId, at: Date.now() };
          setAdultPendingInserts((prev) =>
            prev.map((p) => (p.key === pendingKey ? { ...p, resultId: newId } : p)),
          );
          // Safety net if realtime is slow: never leave a spinner forever.
          window.setTimeout(dropPending, 10_000);
        } else {
          dropPending();
        }
      }).catch((err) => {
        console.warn("[KidAdultMode] insert failed", err);
        dropPending();
        adultFailed();
      });
    },
    [addPlannedItem, adultFailed, serverAdultQueueItems],
  );

  /* Sand ran through: the child adds the promised activity right after Now,
     through the same insert as Pro mode; the promise is then fulfilled. */
  const queuePromiseNext = useCallback(
    async (p: { id: string; conceptId: string | null; label: string }) => {
      if (!p.conceptId) return false;
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("no-session");
        const beforeItemId = serverAdultQueueItems[0]?.id ?? null;
        await addPlannedItem({
          data: {
            accessToken,
            planDate: elijaDayKey(),
            conceptKey: p.conceptId,
            label: p.label,
            minDurationSeconds: 0,
            estimatedDurationMinutes: null,
            ...(beforeItemId ? { beforeItemId } : {}),
          },
        });
        await wishPromises.update(p.id, { status: "done" });
        return true;
      } catch (err) {
        console.warn("[KidPromise] queue next failed", err);
        adultFailed();
        return false;
      }
    },
    [addPlannedItem, adultFailed, serverAdultQueueItems, wishPromises],
  );

  const adultInsert = useCallback(
    (conceptId: string) => {
      const concept = choiceCatalogue?.concepts.find((c) => c.id === conceptId);
      if (concept) adultInsertConcept(concept);
    },
    [adultInsertConcept, choiceCatalogue],
  );

  /* Pro mode: create a brand-new activity with the parent view's drawer. */
  const [adultCreateRequest, setAdultCreateRequest] = useState<
    { key: number; label: string; tags: string[] } | null
  >(null);

  const adultRemove = useCallback(
    (itemId: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(itemId)) return;
      if (adultRemoving.has(itemId)) return;
      if (adultLastInsertedRef.current?.id === itemId) adultLastInsertedRef.current = null;
      // Instant like Parent Live: the card leaves on tap, the server confirms
      // in the background and a failure puts it back with a calm notice.
      setAdultRemoving((prev) => new Set(prev).add(itemId));
      setAdultRemoved((prev) => new Set(prev).add(itemId));
      const clearBusy = () =>
        setAdultRemoving((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      void (async () => {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("no-session");
        await removePlannedItem({ data: { accessToken, plannedDayItemId: itemId } });
        clearBusy();
      })().catch((err) => {
        console.warn("[KidAdultMode] remove failed", err);
        setAdultRemoved((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
        clearBusy();
        adultFailed();
      });
    },
    [adultFailed, adultRemoving, removePlannedItem],
  );

  /* Pro mode moves go through ONE server move that also decides routine
     membership (steps can leave or join an open routine). The kid view shows
     steps flat, so it must never compute positions from top-level rows. */
  const movePlannedItem = useServerFn(movePlannedItemFn);
  const [adultActiveMoving, setAdultActiveMoving] = useState(false);
  const adultMoveTimerRef = useRef<number | null>(null);
  const adultCommitMove = useCallback(
    (itemId: string, beforeId: string | null, touchesActive: boolean) => {
      if (!/^[0-9a-f-]{36}$/i.test(itemId)) return;
      const queueIds = adultQueueItems.map((i) => i.id);
      const lastQueueId = queueIds[queueIds.length - 1] ?? null;
      if (adultMoveTimerRef.current) window.clearTimeout(adultMoveTimerRef.current);
      adultMoveTimerRef.current = null;
      if (touchesActive) setAdultActiveMoving(true);
      else setAdultMoveOrder({ ids: moveIdInDay(queueIds, itemId, beforeId, lastQueueId), movingId: itemId });
      void (async () => {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("no-session");
        await movePlannedItem({
          data: {
            accessToken,
            planDate: elijaDayKey(),
            itemId,
            beforeItemId: beforeId && /^[0-9a-f-]{36}$/i.test(beforeId) ? beforeId : null,
            afterItemId: beforeId ? null : lastQueueId,
          },
        });
        // Stop the spinner; the order itself stays until realtime agrees,
        // and is dropped after 10 s at the latest — never an endless spin.
        setAdultMoveOrder((prev) => (prev ? { ...prev, movingId: "" } : prev));
        if (adultMoveTimerRef.current) window.clearTimeout(adultMoveTimerRef.current);
        adultMoveTimerRef.current = window.setTimeout(() => setAdultMoveOrder(null), 10_000);
      })()
        .catch((err) => {
          console.warn("[KidAdultMode] move failed", err);
          setAdultMoveOrder(null);
          const locked =
            err instanceof Error && /locked-routine|locked-past|move-closed|day-locked/.test(err.message);
          if (locked) {
            toast.error(t("live:adultMode.routineLocked", { defaultValue: "Diese Routine ist abgeschlossen." }));
          } else adultFailed();
        })
        .finally(() => {
          if (touchesActive) setAdultActiveMoving(false);
        });
    },
    [adultFailed, adultQueueItems, movePlannedItem, t],
  );

  const adultMove = useCallback(
    (itemId: string, beforeId: string | null) => adultCommitMove(itemId, beforeId, false),
    [adultCommitMove],
  );

  /* Pro mode: the Now picture joins the drag like any other card. */
  const adultDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over) return;
      const queueIds = adultQueueItems.map((i) => i.id);
      const rect = active.rect.current.translated;
      const horizontal = typeof window !== "undefined" && window.innerWidth < 768;
      const centre = rect ? (horizontal ? rect.left + rect.width / 2 : rect.top + rect.height / 2) : 0;
      const overStart = horizontal ? over.rect.left : over.rect.top;
      const overSize = horizontal ? over.rect.width : over.rect.height;
      const edge = centre < overStart + overSize / 2 ? "before" : "after";
      const result = reorderWithActive(
        activeItem?.id ?? null,
        queueIds,
        String(active.id),
        String(over.id),
        edge,
      );
      if (!result) return;
      const touchesActive = result.movedId === activeItem?.id || result.beforeId === activeItem?.id;
      adultCommitMove(result.movedId, result.beforeId, touchesActive);
    },
    [activeItem?.id, adultCommitMove, adultQueueItems],
  );

  const openFlowDrawer = useCallback(() => {
    playControlTap();
    trackEvent("kid_flow_opened");
    void openChoiceDrawer("flow");
  }, [openChoiceDrawer]);

  const chooseInstead = useCallback(
    async (conceptId: string, categoryTag: string, chosenLabel?: string) => {
      /* Speaks only — the parent message for a veto episode is written by the
         veto RPC, which places "I want Y" above the REPLACEMENT card. Passing
         no parent notification here is deliberate: an active-card anchor would
         file it under the rejected card instead. */
      if (chosenLabel) void voice.speakChildIntent("want", chosenLabel, false);
      const vetoedItemId = activeItem?.id;
      if (!vetoedItemId) {
        setChoiceOpen(false);
        return;
      }
      if (!/^[0-9a-f-]{36}$/i.test(vetoedItemId)) {
        setChoiceOpen(false);
        return;
      }
      if (choicePurpose === "flow") {
        setChoiceBusy(true);
        setChoiceFailed(false);
        const flowKey = `${vetoedItemId}:${conceptId}`;
        const idempotencyKey = flowIdempotencyKeys.current.get(flowKey)
          ?? (typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${vetoedItemId}`);
        flowIdempotencyKeys.current.set(flowKey, idempotencyKey);
        try {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) throw new Error("kid-flow-no-session");
          await insertChildFlow({
            data: {
              accessToken,
              activeItemId: vetoedItemId,
              chosenConceptId: conceptId,
              idempotencyKey,
              categoryTag: categoryTag || null,
              locale: i18n.language?.startsWith("en") ? "en" : "de",
            },
          });
          setChoiceOpen(false);
          setPauseTalkOpen(false);
          await refreshLiveState();
          requestEnergyLedgerReload();
          flowIdempotencyKeys.current.delete(flowKey);
        } catch (err) {
          console.warn("[KidPlannerCanvas] child flow failed", {
            activeItemId: vetoedItemId,
            conceptId,
            error: err instanceof Error ? err.message : String(err),
          });
          setChoiceFailed(true);
        } finally {
          setChoiceBusy(false);
        }
        return;
      }
      setChoiceBusy(true);
      setChoiceFailed(false);
      const chosen = choiceCatalogue?.concepts.find((concept) => concept.id === conceptId);
      const optimisticId = `optimistic-veto-${vetoedItemId}`;
      const optimisticReplacement: PlannerQueueItem = {
        id: optimisticId,
        conceptId,
        label: chosenLabel ?? chosen?.label ?? "",
        symbol: "□",
        status: "active",
        position: 0,
        minDurationSeconds: chosen?.minDurationSeconds,
        estimatedDurationMinutes: chosen?.estimatedDurationMinutes ?? undefined,
        updatedAt: new Date().toISOString(),
        source: "manual",
      };
      const previousPlannerState = plannerStateRef.current;
      pendingQueueMutationsRef.current = [
        ...pendingQueueMutationsRef.current.filter((mutation) => mutation.itemId !== vetoedItemId),
        { kind: "veto", itemId: vetoedItemId, expiresAt: Date.now() + OPTIMISTIC_QUEUE_TTL_MS },
      ];
      dispatchPlanner({ type: "replaceActive", item: optimisticReplacement, now: Date.now() });
      const vetoedAt = new Date().toISOString();
      applyItemLedgerMutation({ kind: "veto", itemId: vetoedItemId, at: vetoedAt });
      setPlannerEpoch((epoch) => epoch + 1);
      setChoiceOpen(false);
      try {
        // A stale session used to swallow the whole veto: no token, no call,
        // no trace. Refresh once, and treat "still no token" as a failure the
        // parent can see in the console instead of silence.
        let accessToken = await getFreshAccessToken();
        if (!accessToken) accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("kid-veto-no-session");
        const result = (await applyChildVeto({
          data: {
            accessToken,
            vetoedItemId,
            chosenConceptId: conceptId,
            categoryTag: categoryTag || null,
            locale: i18n.language?.startsWith("en") ? "en" : "de",
          },
        })) as { plannedDayItemId?: string };
        if (result.plannedDayItemId) {
          const current = plannerStateRef.current;
          dispatchPlanner({
            type: "hydrate",
            queue: current.queue.map((item) =>
              item.id === optimisticId
                ? { ...item, id: result.plannedDayItemId as string, plannedDayItemId: result.plannedDayItemId }
                : item,
            ),
            safeSpaceFallback,
            now: Date.now(),
            previousStartedAt: current.activeStartedAt,
            previousActiveItemId: optimisticId,
          });
        }
        await refreshLiveState();
        requestEnergyLedgerReload();
      } catch (err) {
        // The child never meets an error screen — but the failure must stop
        // being invisible: log it, and keep the chooser open with a calm
        // "try again" so the tap is not silently lost.
        // eslint-disable-next-line no-console
        console.warn("[KidPlannerCanvas] child veto failed", {
          vetoedItemId,
          conceptId,
          categoryTag,
          error: err instanceof Error ? err.message : String(err),
        });
        pendingQueueMutationsRef.current = pendingQueueMutationsRef.current.filter(
          (mutation) => mutation.itemId !== vetoedItemId,
        );
        applyItemLedgerMutation({ kind: "undoVeto", itemId: vetoedItemId });
        dispatchPlanner({
          type: "hydrate",
          queue: previousPlannerState.queue,
          safeSpaceFallback,
          now: Date.now(),
          previousStartedAt: previousPlannerState.activeStartedAt,
          previousActiveItemId: getActiveItem(previousPlannerState)?.id,
        });
        setChoiceOpen(true);
        setChoiceFailed(true);
      } finally {
        setChoiceBusy(false);
      }
    },
    [activeItem?.id, applyChildVeto, choiceCatalogue, choicePurpose, insertChildFlow, refreshLiveState, safeSpaceFallback, voice],
  );
  /* Pro: a parent prepares an answer in the talker before the child asks.
     Same drawer and same wish_promises rows as the parent chat pill. */
  const [proWish, setProWish] = useState<{ concept: { conceptId: string; label: string }; mode: PromiseDrawerMode } | null>(null);
  const proWishPromiseFor = (e: { id: string; label: string; conceptKey?: string | null }) => {
    const today = berlinDay(Date.now());
    const norm = (x: string) => x.trim().toLowerCase();
    return wishPromises.list.find((p) => p.status === "active" && ((!!p.conceptId && (p.conceptId === e.id || p.conceptId === e.conceptKey)) || norm(p.label) === norm(e.label)) && (p.kind !== "pause" || !!pauseForWish(wishPromises.list, { conceptId: p.conceptId, label: p.label }, today)))
      ?? replacedWishToday(wishPromises.list, { conceptId: e.id, label: e.label }, today)
      ?? (e.conceptKey ? replacedWishToday(wishPromises.list, { conceptId: e.conceptKey, label: e.label }, today) : null);
  };
  const proWishPromise = proWish ? proWishPromiseFor({ id: proWish.concept.conceptId, label: proWish.concept.label }) : null;
  const renderTalkWish = (back: () => void, close: () => void) => (
    <>
      <KidChoiceDrawer
        open
        embedded
        onBack={back}
        onOpenChange={(next) => { if (!next) close(); }}
        concepts={choiceCatalogue?.concepts ?? []}
        stats={choiceCatalogue?.stats ?? []}
        imageUrlByConcept={imageUrlByConcept}
        coverByTag={choiceCatalogue?.coverByTag}
        coverModeByTag={choiceCatalogue?.coverModeByTag}
        labelByTag={choiceCatalogue?.labelByTag}
        everything
        badgeFor={promiseBadgeFor}
        talkPro={{
          enabled: adultMode,
          prefs: talkSlotPrefs,
          saving: talkBoard.saving,
          onSetHidden: talkBoard.setHidden,
          onReorder: talkBoard.setOrder,
          onWishAction: (e, mode) => setProWish({ concept: { conceptId: e.id, label: e.label }, mode }),
          hasWishAnswer: (e) => !!proWishPromiseFor(e),
        }}
        onExitPro={() => setAdultMode(false)}
        onProEnter={enterAdultMode}
        headerImageUrl={talkPictures?.[talkAreaSlotKey("wish")]?.url ?? null}
        loading={choiceCatalogueLoading}
        onChoose={(conceptId, _tag, label, conceptKey) => {
          if (answerPromisedWish({ conceptId, label: label ?? "" })) return;
          if (conceptKey && answerPromisedWish({ conceptId: conceptKey, label: label ?? "" })) return;
          const wish = decideTalkWish(label);
          if (wish) void voice.speakChildIntent(wish.intent, wish.label);
        }}
        title={t("live:talk.wishTitle")}
      />
      {proWish ? (
        <WishPromiseDrawer
          open
          mode={proWish.mode === "manage" && !proWishPromise ? "timer" : proWish.mode === "manage" && proWishPromise?.status === "cancelled" ? "gentle" : proWish.mode}
          nested
          concept={proWish.concept}
          messageId=""
          promise={proWish.mode === "manage" || (proWish.mode === "gentle" && proWishPromise?.status === "cancelled") ? proWishPromise : null}
          onOpenChange={(o) => { if (!o) setProWish(null); }}
          create={(p) => wishPromises.create({ ...p, messageId: p.messageId || null })}
          update={wishPromises.update}
          replacementOptions={(choiceCatalogue?.concepts ?? []).map((c) => ({ conceptId: c.id, label: c.label }))}
          history={wishPromises.list}
          overlayClassName="z-[160]"
          contentClassName="z-[161]"
        />
      ) : null}
    </>
  );
  const PLANNED_ITEM_UUID = useMemo(() => /^[0-9a-f-]{36}$/i, []);
  const dispatchKidEvent = useCallback(
    (
      eventType: KidPlannerEventInput["eventType"],
      item?: PlannerQueueItem | null,
    ) => {
      const payload: Omit<KidPlannerEventInput, "accessToken"> = {
        eventType,
        occurredAt: new Date().toISOString(),
        clientMutationId:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        plannedDayItemId:
          item && PLANNED_ITEM_UUID.test(item.id) ? item.id : undefined,
        conceptKey: item?.conceptId,
        label: item?.label,
        position: item?.position,
      };
      /*
       * Ensure a non-stale bearer token before firing: the global auth
       * attacher reads whatever session is cached, so an expired token made
       * the server reject this call with 401 "Invalid token".
       */
      void (async () => {
        try {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) return;
          // Called directly (not via useServerFn) on purpose: telemetry must
          // never enter the router-aware error path. A 401 from the auth
          // middleware arrives as a raw Response, which useServerFn rethrows
          // through the router and surfaced as "Error: [object Response]"
          // with a blank Kid View.
          await recordKidPlannerEventFn({ data: { ...payload, accessToken } });
        } catch {
          /* telemetry is best-effort */
        }
      })();
    },
    [PLANNED_ITEM_UUID],
  );

  const openPauseTalker = useCallback(() => {
    if (!activeItem) return;
    playControlTap();
    trackEvent("kid_pause_used");
    dispatchKidEvent("child_pause", activeItem);
    void voice.speakChildIntent("pause", activeItem.label, true);
    setPauseTalkOpen(true);
  }, [activeItem, dispatchKidEvent, voice]);

  const continuePlan = useCallback(() => {
    if (!activeItem) return;
    playControlTap();
    trackEvent("kid_play_used");
    dispatchKidEvent("child_continue", activeItem);
    void voice.speakChildIntent("continue", activeItem.label, true);
    /* The activity was never cancelled, only held: the bear names it again so
       the child hears exactly where the day carries on — parked on the stage,
       so it is spoken once, after the pause has really closed. */
    stageRef.current = deferNow(stageRef.current, activeItem.label ?? null);
    setPauseTalkOpen(false);
  }, [activeItem, dispatchKidEvent, voice]);

  /* ONE button, ONE state — pause bars while the plan runs, play while it is
     held. The child never sees both at the same time. */
  const togglePlanPause = useCallback(() => {
    if (pauseTalkOpen) continuePlan();
    else openPauseTalker();
  }, [pauseTalkOpen, continuePlan, openPauseTalker]);

  /** The family's own "call mum and dad" sentence — the rail button's voice. */
  const callParents = useCallback(() => {
    voice.prime();
    playControlTap();
    if (!parentButton.enabled) return;
    trackEvent("kid_talk_phrase_spoken", { phrase: "people.wantParent", area: "people" });
    dispatchKidEvent("child_help", activeItem ?? null);
    void voice.speakTalkPhrase("people.wantParent", {
      overrideText: parentButton.spokenText,
      source: "railParent",
    });
  }, [activeItem, dispatchKidEvent, parentButton.enabled, parentButton.spokenText, voice]);

  /**
   * "Später" — never silent. The child only hears "ich mache das später" once
   * the row really moved; a failure keeps the drawer open and answers honestly
   * instead of leaving the tap hanging (returns false for the drawer to show).
   */
  const delayActive = useCallback(async (): Promise<boolean> => {
    if (!activeItem || activeChildChoiceMode !== "flexible" || !PLANNED_ITEM_UUID.test(activeItem.id)) {
      return false;
    }
    const idempotencyKey =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${activeItem.id}`;
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return false;
      await delayCurrentActivity({
        data: { accessToken, plannedDayItemId: activeItem.id, idempotencyKey },
      });
    } catch {
      return false;
    }
    trackEvent("kid_delay_used");
    void voice.speakChildIntent("delay", activeItem.label, true);
    setPauseTalkOpen(false);
    await refreshLiveState();
    return true;
  }, [activeItem, activeChildChoiceMode, delayCurrentActivity, PLANNED_ITEM_UUID, refreshLiveState, voice]);


  // Fire `activity_started` on each transition into a new active item.
  const lastStartedActiveIdRef = useRef<string | null>(null);
  const lastAnnouncedRef = useRef<{ id: string; activity: string | null | undefined; label?: string | null } | null>(null);
  /** The card the child finished on this device — its "fertig" was already said. */
  const locallyDoneIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!hasHydratedPlanner.current) return;
    const id = activeItem?.id ?? null;
    if (!id || id === lastStartedActiveIdRef.current) return;
    // "Jetzt Auto fahren." — 3s after the previous line. The bear never talks
    // into an open question: the line waits until the drawer is closed.
    // Once per card and day: a rebuilt Kid View or a brief flip of the active
    // card never repeats the line.
    // Two identical open copies (same activity) can swap places in live data:
    // nothing new came up, so the bear stays silent. A card that really comes
    // up next is always announced — no time cooldown.
    const nextAct = activeItem?.conceptId || activeItem?.label;
    const prev = lastAnnouncedRef.current;
    const flip = isSameCardFlip({
      prev,
      next: { id, activity: nextAct },
      prevStillOpen: !!prev && queuedItems.some((q) => q.id === prev.id),
    });
    lastAnnouncedRef.current = { id, activity: nextAct, label: activeItem?.label ?? null };
    // R4 "done before now": a card finished elsewhere (parent, live sync) is
    // confirmed first, so the child always hears what ended.
    const prevRow = prev ? (livePlannerQueueToday ?? []).find((q) => q.id === prev.id) : undefined;
    if (!flip && prev && shouldAnnounceRemoteDone({ prevId: prev.id, nextId: id, locallyDoneId: locallyDoneIdRef.current, prevCompletedAt: prevRow?.status === "completed" ? "completed" : null, prevVetoedAt: prevRow?.vetoedAt ?? null })) {
      voice.announceDone(prev.label ?? null);
    }
    if (flip) {
      claimNowLine(announceStore(), { dayKey: elijaDayKey(), itemId: id }, Date.now());
    } else if (claimNowLine(announceStore(), { dayKey: elijaDayKey(), itemId: id }, Date.now())) {
      if (isStageHeld(stageRef.current)) {
        stageRef.current = deferNow(stageRef.current, activeItem?.label ?? null);
      } else {
        voice.announceNow(activeItem?.label ?? null);
      }
    }
    if (!PLANNED_ITEM_UUID.test(id)) {
      lastStartedActiveIdRef.current = id;
      return;
    }
    lastStartedActiveIdRef.current = id;
    dispatchKidEvent("activity_started", activeItem ?? null);
  }, [activeItem, dispatchKidEvent, PLANNED_ITEM_UUID, voice, queuedItems, livePlannerQueueToday]);

  /* Produce any clip pack today's activities are still missing (once, 1 🐟
     per new activity label — playback afterwards is free forever). */
  useEffect(() => {
    if (!voice.ready) return;
    const labels = [activeItem?.label, ...visibleQueuedItems.map((item) => item.label)].filter(
      (label): label is string => Boolean(label),
    );
    if (labels.length === 0) return;
    void voice.ensureLabels(labels);
    // Pre-warm "Ich möchte X" for today's activities so wish taps are instant.
    void voice.prewarmWishes(labels);
  }, [activeItem?.label, visibleQueuedItems, voice]);

  /* The talker pack: the child's own fixed sentences. Produced once per family
     and then cached on the device, so the very first tap already speaks and
     keeps speaking without network. */
  useEffect(() => {
    if (!voice.enabled || !voice.ready) return;
    void voice.ensureTalkPack();
  }, [voice]);

  /* "Noch zwei Minuten Garten." — fires once, two minutes before the active
     card's minimum timer runs out (only for cards long enough for a warning to
     mean anything). Transitions are the hardest moment of the day; a spoken
     pre-warning is the whole point of the bear. */
  const soonWarnedItemId = useRef<string | null>(null);
  useEffect(() => {
    const item = activeItem;
    const durationSeconds = item?.minDurationSeconds ?? 0;
    if (!item || durationSeconds < 240) return;
    if (soonWarnedItemId.current === item.id) return;
    const warnAt = plannerState.activeStartedAt + (durationSeconds - 120) * 1000;
    const delay = warnAt - Date.now();
    if (delay <= 0) {
      soonWarnedItemId.current = item.id;
      return;
    }
    const timer = setTimeout(() => {
      soonWarnedItemId.current = item.id;
      voice.announceSoon(item.label ?? null);
    }, delay);
    return () => clearTimeout(timer);
  }, [activeItem, plannerState.activeStartedAt, voice]);

  /** The bear says the current activity: "Jetzt Auto fahren." */
  const speakActive = useCallback(() => {
    voice.prime();
    if (isNightMode) {
      // "Es ist noch Schlafenszeit." — an answer instead of a silent screen.
      voice.speakNightStill("railBear");
      return;
    }
    voice.speakTap({
      activeLabel: activeItem?.label ?? null,
      activeIndex: 0,
      targetIndex: 0,
    }, "railBear");
  }, [activeItem?.label, isNightMode, voice]);

  /** Tap on the active card: same sentence, but controls keep their meaning. */
  const speakActiveCard = useCallback(() => speakActive(), [speakActive]);


  /** Tap on an upcoming card: anchor in the present, then name the target. */
  const speakQueuedCard = useCallback(
    (index: number, label: string) => {
      voice.prime();
      voice.speakTap({
        activeLabel: activeItem?.label ?? null,
        targetLabel: label,
        activeIndex: 0,
        targetIndex: index + 1,
        targetSelector: `[data-kid-queue-index="${index}"]`,
      });
    },
    [activeItem?.label, voice],
  );


  const recordCompletion = useCallback(
    async (item: PlannerQueueItem | undefined): Promise<boolean> => {
      if (!item) return false;
      // The id we hold IS the planned_day_items.id (UUID) — same source the
      // admin Live view writes back to. Local-id rows would have been
      // shaped out by `shapeQueueForKidView`, but guard anyway.
      if (!PLANNED_ITEM_UUID.test(item.id)) return false;
      // Book it on the spot — the parent cockpit updates in this tick;
      // the reload afterwards only reconciles.
      applyItemLedgerMutation({ kind: "complete", itemId: item.id, at: new Date().toISOString() });
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) throw new Error("kid-completion-no-session");
        const idempotencyKey = completionIdempotencyKeys.current.get(item.id)
          ?? (typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${item.id}`);
        completionIdempotencyKeys.current.set(item.id, idempotencyKey);
        if (adultModeRef.current) {
          await completePlannedItem({ data: { accessToken, plannedDayItemId: item.id, idempotencyKey } });
        } else {
          const result = await completeKidWithProtectionFn({ data: { accessToken, itemId: item.id, key: idempotencyKey } });
          const state = readStreakState((result as { state?: unknown })?.state);
          publishStreakProtection(liveFamilyId, state);
        }
        completionIdempotencyKeys.current.delete(item.id);
        requestEnergyLedgerReload();
        setCompletionFailed(false);
        return true;
      } catch (err) {
        const online = typeof navigator === "undefined" ? true : navigator.onLine;
        if (isNetworkFailure(err, online)) {
          // No network: the card stays done here; it is sent once on reconnect.
          enqueueCompletion({
            itemId: item.id,
            dayKey: elijaDayKey(),
            key: completionIdempotencyKeys.current.get(item.id) ?? `${Date.now()}-${item.id}`,
            at: Date.now(),
          });
          setCompletionFailed(false);
          return true;
        }
        pendingQueueMutationsRef.current = pendingQueueMutationsRef.current.filter(
          (mutation) => mutation.itemId !== item.id,
        );
        applyItemLedgerMutation({ kind: "undo", itemId: item.id });
        requestEnergyLedgerReload();
        setCompletionFailed(true);
        // eslint-disable-next-line no-console
        console.error("[KidView] completion failed", err);
        return false;
      }
    },
    [completePlannedItem, PLANNED_ITEM_UUID, refreshLiveState, liveFamilyId],
  );


  // Reconnect: send each offline check-off once; the server stays the authority.
  useEffect(() => {
    let running = false;
    const flush = async () => {
      if (running || (typeof navigator !== "undefined" && !navigator.onLine)) return;
      const today = elijaDayKey();
      const pending = readOutbox().filter((e) => e.dayKey === today);
      if (pending.length === 0) return;
      running = true;
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        for (const entry of pending) {
          try {
            await completeKidWithProtectionFn({ data: { accessToken, itemId: entry.itemId, key: entry.key } });
            dequeueCompletion(entry.itemId);
          } catch (err) {
            if (isNetworkFailure(err, navigator.onLine)) return;
            dequeueCompletion(entry.itemId); // refused for good: the server's state wins
          }
        }
        requestEnergyLedgerReload();
        void refreshLiveState();
      } finally {
        running = false;
      }
    };
    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [refreshLiveState]);

  const handleHoldUnlock = useCallback(
    (kind: "timer" | "lock") => {
      const item = activeItemRef.current;
      if (!item) return;
      setUnlockedByHold((list) => [...list.filter((u) => u.itemId !== item.id || u.kind !== kind), { itemId: item.id, kind }]);
      if (kind === "lock" && PLANNED_ITEM_UUID.test(item.id) && (typeof navigator === "undefined" || navigator.onLine)) {
        void (async () => {
          try {
            const accessToken = await getFreshAccessToken();
            if (accessToken) await togglePlannedItemLockFn({ data: { accessToken, plannedDayItemId: item.id, isLocked: false } });
          } catch { /* offline or refused: stays lifted on this device only */ }
        })();
      }
    },
    [PLANNED_ITEM_UUID],
  );

  const handleHoldLock = useCallback(() => {
    const item = activeItemRef.current;
    if (!item || adultMode) return;
    setUnlockedByHold((list) => list.filter((u) => !(u.itemId === item.id && u.kind === "lock")));
    const current = plannerStateRef.current;
    dispatchPlanner({
      type: "hydrate",
      queue: current.queue.map((q) => (q.id === item.id ? { ...q, isLocked: true } : q)),
      safeSpaceFallback,
      now: Date.now(),
      previousStartedAt: current.activeStartedAt,
    });
    if (PLANNED_ITEM_UUID.test(item.id) && (typeof navigator === "undefined" || navigator.onLine)) {
      void (async () => {
        try {
          const accessToken = await getFreshAccessToken();
          if (accessToken) await togglePlannedItemLockFn({ data: { accessToken, plannedDayItemId: item.id, isLocked: true } });
        } catch { /* offline or refused: stays locked on this device */ }
      })();
    }
  }, [PLANNED_ITEM_UUID, adultMode, safeSpaceFallback]);

  /* ------------------------------------------------------------------ */
  /* The bear's question right after a card is done                       */
  /* ------------------------------------------------------------------ */
  /* "Mittagessen ist fertig." → "Was hast du gegessen?" The child answers
     with the same tiles and the same voice it already knows from the talker.
     While the question is open the bear stays quiet about the next card. */
  const [autoLogAsk, setAutoLogAsk] = useState<{
    itemId: string;
    kind: AutoLogKind;
    label: string | null;
    idleCloseSeconds: number;
  } | null>(null);
  /* One quiet stage: held from the check-off until the question is answered
     (or turns out not to exist). Only then is the next card announced. */
  const stageRef = useRef<SpeechStage>(OPEN_STAGE);
  const activeItemRef = useRef(activeItem);
  activeItemRef.current = activeItem;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const releaseSpeechStage = useCallback(() => {
    const { stage, announce } = releaseStage(stageRef.current);
    stageRef.current = stage;
    if (!announce) return;
    // Only the card that is still current is named — never a stale parked line.
    const current = activeItemRef.current;
    if (!current || (current.label ?? null) !== announce.label) return;
    voiceRef.current.announceNow(announce.label);
  }, []);

  /* The pause drawer holds the stage too: a card switched from Live while
     the child rests is named only after the pause closes. */
  useEffect(() => {
    if (!pauseTalkOpen) return;
    stageRef.current = holdStage(stageRef.current);
    return () => releaseSpeechStage();
  }, [pauseTalkOpen, releaseSpeechStage]);

  const askAfterKidComplete = useCallback(
    (itemId: string | null, label: string | null) => {
      if (!itemId || !PLANNED_ITEM_UUID.test(itemId)) return;
      stageRef.current = holdStage(stageRef.current);
      let settled = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        releaseSpeechStage();
      };
      // Safety net: no answer (offline, slow server) never keeps the bear mute.
      const safety = setTimeout(settle, STAGE_SAFETY_MS);
      void (async () => {
        let asked = false;
        try {
          const accessToken = await getFreshAccessToken();
          if (!accessToken) return;
          const res = (await resolveAutoLogForItemFn({
            data: { accessToken, plannedDayItemId: itemId },
          })) as {
            kind: AutoLogKind | null;
            label: string | null;
            idleCloseSeconds: number;
          };
          if (!res.kind || settled) return;
          asked = true;
          settled = true;
          clearTimeout(safety);
          setAutoLogAsk({
            itemId,
            kind: res.kind,
            label: res.label ?? label,
            // The family setting decides how long the quiet close waits.
            idleCloseSeconds: res.idleCloseSeconds || AUTOLOG_IDLE_CLOSE_SECONDS,
          });
          // The bear asks straight away — the child's screen, not an announcement.
          void voice.announceAutoLogQuestion(res.kind);
        } catch {
          /* the child's screen never shows a logging error */
        } finally {
          // No question follows: the stage opens and the next card is named.
          if (!asked) {
            clearTimeout(safety);
            settle();
          }
        }
      })();
    },
    [PLANNED_ITEM_UUID, releaseSpeechStage, voice],
  );

  /* ------------------------------------------------------------------ */
  /* Drag-to-complete                                                    */
  /* ------------------------------------------------------------------ */
  function completeActive() {
    if (runtimePhaseRef.current !== "idle" && runtimePhaseRef.current !== "dragging") return;
    if (activeLocked || timerLocked) {
      // The shared completion path never lets a drag, check tap, keyboard
      // activation, or micro-step completion bypass a parent/timer lock.
      setIsDropZoneActive(false);
      setAutoCompleting(false);
      setRuntimePhase("idle");
      return;
    }
    // Dragging the bedtime card into the slot starts the night like the moon
    // tap — the card stays open so the parent can tick it in the morning.
    if (activeIsBedtimeNight && activeItem) {
      setIsDropZoneActive(false);
      setAutoCompleting(false);
      playControlTap();
      setNightCard({ label: activeItem.label, imageUrl: imageUrlByConcept.get(activeItem.conceptId) ?? null });
      setFocusOpen(false);
      setIsNightMode(true);
      setRuntimePhase("night");
      void kidNight.startNight();
      return;
    }
    // Only a "Nacht-Ruhe" activity starts the night — an empty list never does.
    const bedtime = isBedtimeActivity({
      isBedtime: activeItem ? bedtimeFlags.get(activeItem.conceptId) : null,
      label: activeItem?.label ?? null,
    });
    // The night starts by tapping the bedtime card, never by finishing it.
    nightModeAfterCompletion.current = false;
    setCompletionFailed(false);
    setPromotingItemId(visibleQueuedItems[0]?.id ?? null);
    completionFinalizedRef.current = false;
    if (activeItem) {
      pendingQueueMutationsRef.current = [
        ...pendingQueueMutationsRef.current.filter((mutation) => mutation.itemId !== activeItem.id),
        { kind: "complete", itemId: activeItem.id, expiresAt: Date.now() + OPTIMISTIC_QUEUE_TTL_MS },
      ];
    }
    setFocusOpen(false);
    setRuntimePhase("completing");
    // The card slots home: one warm, low "clack" and a single short buzz.
    playSlotClose();
    pulseElijaHaptics(14);

    // "Garten ist fertig." — one second after the completion sound.
    locallyDoneIdRef.current = activeItem?.id ?? null;
    voice.announceDone(activeItem?.label ?? null);
    // Last card of the day: "Alles fertig. Gut gemacht." — the queue spaces it
    // calmly behind the completion line.
    if (visibleQueuedItems.length === 0 && !bedtime) voice.announceDayDone();
    // Bedtime is logged silently in Kid View: no "Wie war es?" while the
    // child settles. The parent view still opens the note as before.
    if (!bedtime) askAfterKidComplete(activeItem?.id ?? null, activeItem?.label ?? null);
    setIsDropZoneActive(false);
  }

  function finishCompletionAnimation() {
    if (runtimePhaseRef.current !== "completing" || completionFinalizedRef.current) return;
    completionFinalizedRef.current = true;
    const previousPlannerState = plannerStateRef.current;
    const mutationId = ++completionMutationRef.current;
    dispatchPlanner({ type: "completeActive", now: Date.now() });
    void recordCompletion(activeItem).then((succeeded) => {
      if (succeeded || completionMutationRef.current !== mutationId) return;
      dispatchPlanner({
        type: "hydrate",
        queue: previousPlannerState.queue,
        safeSpaceFallback,
        now: Date.now(),
        previousStartedAt: previousPlannerState.activeStartedAt,
        previousActiveItemId: getActiveItem(previousPlannerState)?.id,
      });
      setPlannerEpoch((epoch) => epoch + 1);
      void refreshLiveState();
    });
    if (nightModeAfterCompletion.current) {
      setIsNightMode(true);
      void kidNight.startNight();
    }
    setPlannerEpoch((epoch) => epoch + 1);
    setPromotingItemId(null);
    setIsDropZoneActive(false);
    setAutoCompleting(false);
    setRuntimePhase(nightModeAfterCompletion.current ? "night" : "idle");
  }

  /** Steps stay a help signal: the parents see "braucht Hilfe" on the row. */
  const openMicroSteps = useCallback(() => {
    playControlTap();
    trackEvent("kid_micro_steps_opened");
    dispatchKidEvent("child_help", activeItem ?? null);
    if (activeItem) void voice.speakChildIntent("help", activeItem.label, true);
    setStepsOpen(true);
  }, [activeItem, dispatchKidEvent, voice]);

  /** The pill the child taps under the card and again inside the drawer. */
  const activeIsBedtimeNight = Boolean(
    !adultMode && isNightModeEnabled && activeItem &&
      isBedtimeActivity({ isBedtime: bedtimeFlags.get(activeItem.conceptId), label: activeItem.label }),
  );
  const renderMediaControls = (dock = false) => (
    <KidMediaControls
      paused={pauseTalkOpen}
      onToggle={togglePlanPause}
      pauseLabel={t("live:kidControls.pause")}
      playLabel={t("live:kidControls.play")}
      right={mediaRightSlot}
      skipDisabled={!completionAllowed && !activeIsBedtimeNight}
      skipMoon={activeIsBedtimeNight}
      skipLabel={activeIsBedtimeNight ? t("live:kidControls.startNight") : t("live:kidControls.skip")}
      onSkip={() => {
        if (activeIsBedtimeNight && activeItem) {
          playControlTap();
          setNightCard({ label: activeItem.label, imageUrl: imageUrlByConcept.get(activeItem.conceptId) ?? null });
          setFocusOpen(false);
          setIsNightMode(true);
          setRuntimePhase("night");
          void kidNight.startNight();
          return;
        }
        trackEvent("kid_skip_used");
        completeFromCheck();
      }}
      timerLabel={t("live:kidControls.timer")}
      timerPieStyle={timerPieStyle}
      timerPulse={isTimerUnlockedPulse}
      onTimerPulseEnd={() => setIsTimerUnlockedPulse(false)}
      lockedLabel={t("live:kidControls.locked")}
      onLockedTap={callParents}
      onHoldUnlock={handleHoldUnlock}
      onHoldLock={handleHoldLock}
      stepsLabel={t("live:microSteps.showMe")}
      hasSteps={activeStepVisibility !== "none"}
      onSteps={openMicroSteps}
      flowLabel={t("live:kidControls.flow")}
      onFlow={openFlowDrawer}
      dock={dock}
      slotPhase={dock ? slotPhase : undefined}
      slotRef={dock ? dropZoneRef : undefined}
    />
  );

  /* Lock beats timer beats skip: a timer that runs out next to a parent lock
     would promise the child something they cannot have. */
  const mediaRightSlot: KidMediaRightSlot = activeLocked
    ? "locked"
    : timerLocked && ((activeItem?.minDurationSeconds ?? 0) > 0 || streakProgress < 1)
      ? "timer"
      : "skip";

  const completionAllowed = canCompleteSlot({
    hasActiveItem: Boolean(activeItem),
    itemLocked: activeLocked,
    timerLocked,
    busy: runtimePhase !== "idle",
  });

  const completeFromCheck = useCallback(() => {
    if (!completionAllowed) return;
    voice.prime();
    setAutoCompleting(true);
    setRuntimePhase("dragging");
    const step = completionStepDelay(Boolean(prefersReducedMotion));
    window.setTimeout(() => setIsDropZoneActive(true), step);
    window.setTimeout(() => completeActive(), step * 2);
  }, [completionAllowed, prefersReducedMotion, voice]);

  useEffect(() => {
    if (runtimePhase !== "completing") return;
    const fallback = window.setTimeout(
      finishCompletionAnimation,
      prefersReducedMotion ? 180 : 900,
    );
    return () => window.clearTimeout(fallback);
  }, [runtimePhase, prefersReducedMotion]);

  /* ------------------------------------------------------------------ */
  /* Local-only "reset for testing" — dev/QA convenience.               */
  /* Visual rewind: marks state back to active/next/later without       */
  /* touching the server. Next live snapshot re-asserts the truth.      */
  /* ------------------------------------------------------------------ */
  /* Real reload: start screen, fresh plan + pictures, back to the kid view.
     After 10 s without success the page reloads for real (kid view resumes). */
  const hardReloadKidView = useCallback(async () => {
    setHardReloading(true);
    const fallback = window.setTimeout(() => window.location.reload(), HARD_RELOAD_TIMEOUT_MS);
    try {
      clearSymbolImageVariantCache();
      await refreshLiveState();
      setPicturesEpoch((n) => n + 1);
      window.clearTimeout(fallback);
    } catch {
      window.clearTimeout(fallback);
      toast(t("live:kiosk.reloadOffline", { defaultValue: "Offline – später erneut" }));
    } finally {
      setHardReloading(false);
    }
  }, [refreshLiveState, t]);

  const resetPlannerForTesting = useCallback(() => {
    // Wave 2 — also surfaces as `panic_override` telemetry. This is the
    // only manual "abort current activity" affordance on the kid surface.
    dispatchKidEvent("panic_override", activeItem ?? null);
    setRuntimePhase("resetting");
    setIsDropZoneActive(false);
    setPromotingItemId(null);
    unlockedChimeForItem.current = null;
    nightModeAfterCompletion.current = false;
    setIsNightMode(false);
    dispatchPlanner({ type: "restartQueue", now: Date.now() });
    setPlannerEpoch((epoch) => epoch + 1);
    window.setTimeout(() => setRuntimePhase("idle"), 0);
  }, [dispatchKidEvent, activeItem]);


  // A parent released the morning: the night ends on every child device.
  const releasedAtRef = useRef(kidNight.state.releasedAt);
  useEffect(() => {
    const released = kidNight.state.releasedAt;
    if (released === releasedAtRef.current) return;
    releasedAtRef.current = released;
    if (!released || kidNight.active) return;
    nightModeAfterCompletion.current = false;
    setIsNightMode(false);
    setNightTalkOpen(false);
    setNightCard(null);
    setRuntimePhase("idle");
  }, [kidNight.state.releasedAt, kidNight.active]);

  // Hidden grown-up door (5 taps within 900ms): opens the parent view; the
  // night itself ends only there ("Tag starten").
  const hiddenWakeTapCount = useRef(0);
  const hiddenWakeTapTimer = useRef<number | null>(null);
  function registerHiddenWakeTap() {
    hiddenWakeTapCount.current += 1;
    if (hiddenWakeTapTimer.current) window.clearTimeout(hiddenWakeTapTimer.current);
    hiddenWakeTapTimer.current = window.setTimeout(() => {
      hiddenWakeTapCount.current = 0;
    }, 900);
    if (hiddenWakeTapCount.current < 5) return;
    hiddenWakeTapCount.current = 0;
    if (onExit) onExit();
    else window.location.assign("/admin/live");
  }

  /* ------------------------------------------------------------------ */
  /* Render branches                                                    */
  /* ------------------------------------------------------------------ */
  const isInitialLoad =
    livePlannerQueueToday === null && (liveStatus === "loading" || liveStatus === "idle");
  if (isInitialLoad) {
    return (
      <StartupSplash
        variant="boot"
        status={t("demo:boot.starting", { defaultValue: "Elija OS wird gestartet …" })}
      />
    );
  }

  return (
    <>
    {hardReloading ? (
      <StartupSplash
        variant="boot"
        zClassName="z-[220]"
        status={t("demo:boot.starting", { defaultValue: "Elija OS wird gestartet …" })}
      />
    ) : null}
    <main
      className="elija-kiosk-shell bg-elija-void text-elija-foreground"
      // iPad Safari only lets audio start from a gesture: unlock the bear's
      // voice on the very first touch anywhere, so the first announcement of
      // the day is never swallowed.
      onPointerDownCapture={() => voice.prime()}
    >
      {proOfflineHint ? (
        <div role="status" className="pointer-events-none fixed left-1/2 top-[max(1rem,env(safe-area-inset-top))] z-[260] flex h-11 -translate-x-1/2 items-center gap-2 rounded-full border border-elija-line/60 bg-elija-void/90 px-4 text-base font-semibold text-elija-foreground motion-safe:animate-in motion-safe:fade-in">
          <Plane className="h-5 w-5 text-elija-safe" aria-hidden />
          <Check className="h-5 w-5 text-elija-safe" aria-hidden strokeWidth={3} />
          <span>{t("live:offline.proOffline")}</span>
        </div>
      ) : null}
      {parentTalk.waiting ? (
        <ParentMessageBanner
          message={parentTalk.waiting}
          onPlay={() => void parentTalk.playWaiting()}
          onDismiss={parentTalk.dismissWaiting}
        />
      ) : parentTalk.speaking ? (
        parentTalk.speaking.kind === "bear" && !parentTalk.speaking.demoNotice && showBearSpotlight(bearPresence.mode, voice.bearLine, { adultMode })
          ? null
          : <ParentSpeakingBanner message={parentTalk.speaking} />
      ) : null}
      {/* Parent controls (kiosk exit and restart) stay beside the active card. */}


      {quietNight.dimmed && !isNightMode ? (
        <div aria-hidden data-night-dim className="pointer-events-none fixed inset-0 z-[60] bg-slate-950/45" />
      ) : null}
      {isNightMode ? (
        <NightModeScene
          type={nightModeSettings.enabledType}
          onHiddenWakeTap={registerHiddenWakeTap}
          card={nightCard?.imageUrl ? nightCard : nightPictures.bedtime ?? nightCard ?? { label: t("live:kidNight.cardFallback", { defaultValue: "Schlafen im Bett" }), imageUrl: null }}
          onTalk={() => {
            voice.prime();
            setNightTalkOpen(true);
          }}
          talkLabel={t("live:kidNight.talk", { defaultValue: "Etwas sagen" })}
          onCardTap={() => {
            voice.prime();
            voice.speakNightStill("railBear");
          }}
        />
      ) : null}
      {isNightMode ? <BearSpotlight mode={bearPresence.mode} adultMode={adultMode} /> : null}
      {isNightMode ? null : (
        <KidAdultDndProvider
          onDragEnd={adultDragEnd}
          activePreview={
            activeItem ? (
              <div className="glass-kid h-24 w-24 overflow-hidden rounded-2xl shadow-2xl ring-4 ring-elija-adult">
                <KidConceptImage
                  src={imageUrlByConcept.get(activeItem.conceptId)}
                  className="h-full w-full rounded-2xl"
                  innerRoundedClassName="rounded-2xl"
                />
              </div>
            ) : null
          }
        >
        {typeof document !== "undefined"
          ? createPortal(
              <>
                <div className="kid-backdrop" aria-hidden="true" />
                <div className="kid-statusbar-cover" data-focus={focusLayout || undefined} aria-hidden="true" />
              </>,
              document.body,
            )
          : null}
        <section
          className={cn("flex min-h-dvh flex-col md:grid", focusLayout && "h-dvh max-h-dvh overflow-hidden [&>*:first-child]:flex-1", "md:grid md:h-dvh md:overflow-hidden", focusLayout ? "md:grid-cols-1" : "md:grid-cols-[3fr_2fr]")}
          aria-label="Visual day planner"
          onScroll={undefined}
        >
          <div data-focus={focusLayout || undefined} data-compact={(focusLayout && focusCompact) || undefined} className="relative flex min-h-[62vh] data-[focus]:min-h-0 data-[focus]:justify-center data-[focus]:pb-[max(1.5rem,env(safe-area-inset-bottom))] flex-col items-center justify-center p-4 pb-8 pt-[calc(env(safe-area-inset-top)+clamp(1rem,4dvh,3rem)+clamp(0px,calc((100dvh-800px)/3),2.5rem))] md:h-dvh md:min-h-0 md:justify-start md:p-10 md:pb-28  data-[focus]:md:justify-center data-[focus]:md:p-6">
            {/* Portal to <body>: an ancestor creates a containing block, which
                made `fixed` hug the stage instead of the screen edges. */}
            {adultMode && typeof document !== "undefined" ? createPortal(
              <>
                {/* Rounded frame inside the safe area, so it follows the
                    device corners instead of vanishing behind them. The PRO
                    seal is part of the frame, tucked into its top-right corner. */}
                <div
                  aria-hidden
                  className="pointer-events-none fixed z-[110] border-4 border-elija-adult"
                  style={{
                    top: "max(2px, env(safe-area-inset-top))",
                    right: "max(2px, env(safe-area-inset-right))",
                    bottom: "max(2px, env(safe-area-inset-bottom))",
                    left: "max(2px, env(safe-area-inset-left))",
                    boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--elija-foreground) 22%, transparent)",
                  }}
                />
                <button
                  type="button"
                  onClick={toggleAdultMode}
                  className="fixed z-[111] flex min-h-11 items-center gap-2 rounded-bl-2xl bg-elija-adult pl-4 pr-4 text-sm font-semibold uppercase tracking-[0.18em] text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-foreground/60"
                  style={{
                    top: "max(2px, env(safe-area-inset-top))",
                    right: "max(2px, env(safe-area-inset-right))",
                  }}
                  aria-label={t("live:adultMode.exit", { defaultValue: "Erwachsenen-Modus beenden" })}
                >
                  {t("live:adultMode.badge", { defaultValue: "Erwachsene" })}
                  <span aria-hidden className="h-4 w-px bg-elija-foreground/40" />
                  <X className="h-4 w-4" strokeWidth={2.25} aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setBearPresenceOpen(true)}
                  data-bear-presence-open=""
                  className="fixed z-[111] flex min-h-11 items-center gap-2 rounded-tr-2xl bg-elija-adult pl-2 pr-4 text-sm font-semibold text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-foreground/60"
                  style={{ bottom: "max(2px, env(safe-area-inset-bottom))", left: "max(2px, env(safe-area-inset-left))" }}
                >
                  <BearPersonaAvatar size={32} />
                  {t("live:bearPresence.pill")}
                </button>
              </>,
              document.body,
            ) : null}
            <BearSpotlight mode={bearPresence.mode} adultMode={adultMode} />
            <BearPresenceDrawer open={bearPresenceOpen} onOpenChange={setBearPresenceOpen} mode={bearPresence.mode} onChange={bearPresence.setMode} />

            {/* The whole stage (rail, card, title, timer row, slot) is ONE
                vertically centred block, so the picture is the hero on the
                phone as well. The timer/lock row keeps its reserved
                min-height, so nothing shifts when they mount. */}
            <div className="flex w-full flex-1 flex-col items-center justify-center md:justify-center md:pt-0">
              <div className={`relative grid w-full items-start transition-[gap,padding] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${focusLayout ? "grid-cols-[minmax(0,1fr)] gap-0 px-0 md:justify-center" : "grid-cols-[48px_minmax(0,1fr)] gap-2 pl-1 pr-3 sm:gap-3 sm:pl-2 sm:pr-4 md:grid-cols-[56px_minmax(0,460px)] md:justify-center md:gap-5 md:px-0"}`}>
                {/* In-flow capsule beside the card; in Focus (theatre mode) it
                    becomes a horizontal pill floating over the picture. */}
                {focusLayout ? null : (
                <GlassPanel
                  tone="ink"
                  data-kid-control-rail
                  className={cn(
                    "z-40 flex shrink-0 items-center rounded-full border border-elija-line/40 shadow-none transition-[transform,opacity] duration-[600ms] ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none",
                    focusShown && !focusLayout && "pointer-events-none -translate-x-24 opacity-0",
                    focusLayout
                      ? "talk-menu-glass absolute left-3 top-10 flex-row gap-1.5 p-1 md:left-[calc(50%-min(450px,41vh)+1rem)] md:top-11 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700"
                      : "w-12 flex-col gap-1 p-0.5 md:w-14 md:gap-1.5 md:p-1.5",
                  )}
                >

                  {/* The child learned this button first: tapping the bear opens
                      the speaking board, exactly like the speak button below.
                      Reading the activity out loud stays on the card tap. */}
                  {focusShown ? null : <>
                  <KidBearButton
                    onLongPress={toggleAdultMode}
                    longPressMs={ADULT_MODE_HOLD_MS}
                    adultActive={adultMode}
                    holdTone={deviceOnline ? "adult" : "offline"}
                    label={isDemoShell && !isExperienceEmbed() ? t("demo:hub.exitAria") : t("live:talk.openBoard", { defaultValue: "Sprechen" })}
                    onClick={() => {
                      // Public demo: the bear logo is the way back to the website.
                      if (isDemoShell && !isExperienceEmbed()) { exitDemo(); return; }
                      voice.prime();
                      playControlTap();
                      trackEvent("kid_talker_opened");
                      setTalkOpen(true);
                    }}
                  />
                  {/* Short tap is the family's child action; holding leaves the
                      kid view. Instant-switch devices keep their existing rule. */}
                  <KidOverlayExitButton
                    onExit={onExit ?? (() => { window.location.assign("/admin/live"); })}
                    {...(parentButton.enabled
                      ? {
                          onChildTap: () => {
                            voice.prime();
                            playControlTap();
                            trackEvent("kid_talk_phrase_spoken", {
                              phrase: "people.wantParent",
                              area: "people",
                            });
                            void voice.speakTalkPhrase("people.wantParent", {
                              overrideText: parentButton.spokenText,
                              source: "railParent",
                            });
                          },
                        }
                      : {})}
                    icon={parentButton.icon}
                    childLabel={parentButton.spokenText}
                    speaking={
                      voice.playback.source === "railParent" && voice.playback.phase === "playing"
                    }
                  />
                  </>}
                  {/* The one obvious way into the speaking board (not in Focus:
                      a tap on the picture returns to the plan and its talker). */}
                  {focusLayout ? null : <KidTalkButton
                    className={adultMode ? "!border-2 !border-elija-adult shadow-[0_0_12px_var(--elija-adult)]" : undefined}
                    label={t("live:talk.openBoard", { defaultValue: "Sprechen" })}
                    onClick={() => {
                      voice.prime();
                      playControlTap();
                      trackEvent("kid_talker_opened");
                      setTalkOpen(true);
                    }}
                  />}

                  {focusShown ? null : <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      playControlTap();
                      setResetFeedback(true);
                      void hardReloadKidView();
                      resetPlannerForTesting();
                      window.setTimeout(
                        () => setResetFeedback(false),
                        prefersReducedMotion ? 120 : 360,
                      );
                    }}
                    aria-label={t("live:kiosk.reloadDay", { defaultValue: "Tag neu laden" })}
                    aria-busy={resetFeedback || undefined}
                    className={cn(
                      "h-11 w-11 shrink-0 rounded-full text-elija-foreground/70 transition-all hover:bg-elija-foreground/10 focus-visible:ring-4 focus-visible:ring-elija-safe/70 active:scale-90 motion-reduce:transition-none",
                      resetFeedback && "bg-elija-foreground/15 text-elija-foreground ring-2 ring-elija-foreground/25",
                    )}
                  >
                    <RotateCcw
                      className={cn("h-5 w-5", resetFeedback && "motion-safe:animate-spin")}
                      strokeWidth={2}
                    />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (adultMode) return;
                      /* Tap sound only when turning sound ON — muting stays quiet. */
                      if (!voice.enabled) playControlTap();
                      void voice.toggleEnabled();
                    }}
                    disabled={adultMode}
                    aria-disabled={adultMode || undefined}
                    aria-pressed={adultMode ? undefined : voice.enabled}
                    title={adultMode ? t("live:adultMode.mutedInPro", { defaultValue: "Im Pro-Modus stumm" }) : undefined}
                    aria-label={
                      adultMode
                        ? t("live:adultMode.mutedInPro", { defaultValue: "Im Pro-Modus stumm" })
                        : voice.enabled
                          ? t("live:voice.toggleOff", { defaultValue: "Bär-Stimme aus" })
                          : t("live:voice.toggleOn", { defaultValue: "Bär-Stimme an" })
                    }
                    className={cn(
                      "relative h-11 w-11 shrink-0 rounded-full text-elija-foreground/70 transition-all hover:bg-elija-foreground/10 focus-visible:ring-4 focus-visible:ring-elija-safe/70 active:scale-90 motion-reduce:transition-none",
                      adultMode && "cursor-not-allowed text-elija-foreground/40 opacity-100 disabled:opacity-100",
                    )}
                  >
                    {adultMode ? (
                      <>
                        <VolumeX className="h-5 w-5" strokeWidth={2} />
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-elija-panel text-elija-foreground ring-1 ring-elija-line">
                          <Lock className="h-3 w-3" strokeWidth={2.5} aria-hidden />
                        </span>
                      </>
                    ) : voice.enabled ? (
                      <Volume2 className="h-5 w-5" strokeWidth={2} />
                    ) : (
                      <VolumeX className="h-5 w-5" strokeWidth={2} />
                    )}
                  </Button>
                  {themeSwitcherVisible ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        playControlTap();
                        setThemeOpen(true);
                      }}
                      aria-label={t("live:kidTheme.open", { defaultValue: "Andere Bilder" })}
                      className="h-11 w-11 shrink-0 rounded-full text-elija-foreground/70 transition-all hover:bg-elija-foreground/10 focus-visible:ring-4 focus-visible:ring-elija-safe/70 active:scale-90 motion-reduce:transition-none"
                    >
                      <Palette className="h-5 w-5" strokeWidth={2} />
                    </Button>
                  ) : null}
                  </>}
                </GlassPanel>
                )}
                <div data-kid-card-lane className={cn("relative -mt-7 flex min-w-0 flex-col items-center overflow-hidden pt-7 transition-[max-width] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none", focusLayout && "w-full overflow-visible pb-6")}>
                  {focusLayout ? <div aria-hidden className="elija-focus-glow pointer-events-none absolute left-1/2 top-[42%] -z-10 h-[70%] w-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full" /> : null}
                  <AnimatePresence mode="sync" initial={false}>
                  <ActivePlannerCard
                    key={`${plannerEpoch}:${activeItem?.id ?? "safe-space"}`}
                    item={activeItem}
                    fallbackLabel={safeSpaceFallback.label}
                    fallbackGlyph={safeSpaceFallback.glyph}
                    imageUrl={activeItem ? imageUrlByConcept.get(activeItem.conceptId) : undefined}
                    imageStoragePath={
                      activeItem ? storagePathByConcept.get(activeItem.conceptId) : undefined
                    }

                    imageUrlByConcept={imageUrlByConcept}
                    phase={runtimePhase}
                    cardRef={activeCardRef}
                    runtimePhaseRef={runtimePhaseRef}
                    timerLocked={timerLocked}
                    isLocked={activeLocked}
                    dropThreshold={slotGeometry.dropThreshold}
                    insertDistance={slotGeometry.insertDistance}
                    autoCompleting={autoCompleting}
                    reducedMotion={Boolean(prefersReducedMotion)}
                    focused={focusLayout}
                    compact={false}
                    onDragStateChange={setIsDropZoneActive}
                    onDragStartAllowed={() => setRuntimePhase("dragging")}
                    onDragCancel={() => setRuntimePhase("idle")}
                    onTimerRejectedDrag={() => dispatchKidEvent("timer_rejected_drag", activeItem ?? null)}
                    onComplete={completeActive}
                    onCompleteAnimationDone={finishCompletionAnimation}
                    onTap={() => {
                      // Bedtime card: a tap starts the night (like Focus, but
                      // only a parent can end it). It never completes the card.
                      if (!adultMode && isNightModeEnabled && activeItem && isBedtimeActivity({
                        isBedtime: bedtimeFlags.get(activeItem.conceptId),
                        label: activeItem.label,
                      })) {
                        playControlTap();
                        setNightCard({ label: activeItem.label, imageUrl: imageUrlByConcept.get(activeItem.conceptId) ?? null });
                        setFocusOpen(false);
                        setIsNightMode(true);
                        setRuntimePhase("night");
                        void kidNight.startNight();
                        return;
                      }
                      // Entering focus also reads the card; leaving is silent.
                      // Pro mode edits the card; it never zooms or speaks.
                      if (adultMode) return;
                      setFocusOpen((open) => !open);
                      if (!focusShown) queueMicrotask(speakActiveCard);
                    }}
                    vetoSlot={<>
                    {!adultMode && !focusShown && activeItem && activeStepVisibility !== "none" ? (
                      /* Micro steps live on the card too (the pause menu stays):
                         same glass chip as the other kid buttons, bottom-left. */
                      <button
                        type="button"
                        data-kid-card-steps
                        className="glass-kid absolute bottom-3 left-3 z-10 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70"
                        aria-label={t("live:microSteps.showMe")}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          openMicroSteps();
                        }}
                      >
                        <Footprints className="h-6 w-6" aria-hidden />
                      </button>
                    ) : null}
                    {adultMode && activeItem ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute left-3 top-3 z-10 h-12 w-12 rounded-full border-2 border-elija-adult bg-elija-panel/90 text-elija-foreground shadow-lg backdrop-blur-md hover:bg-elija-panel focus-visible:ring-4 focus-visible:ring-elija-adult/70"
                        aria-label={t("live:adultMode.remove", { defaultValue: "Entfernen" })}
                        onPointerDown={(event) => event.stopPropagation()}
                        disabled={adultRemoving.has(activeItem.id)}
                        aria-busy={adultRemoving.has(activeItem.id)}
                        onClick={(event) => {
                          event.stopPropagation();
                          adultRemove(activeItem.id);
                        }}
                      >
                        {adultRemoving.has(activeItem.id) ? (
                          <Loader2 className="h-6 w-6 animate-spin" />
                        ) : (
                          <X className="h-6 w-6" />
                        )}
                      </Button>
                    ) : null}
                    {adultMode && activeItem ? (
                      <KidAdultActiveHandle
                        label={`${t("live:adultMode.move", { defaultValue: "Verschieben" })}: ${activeItem.label}`}
                        busy={adultActiveMoving}
                      />
                    ) : null}
                    </>}
                  />
                  </AnimatePresence>
                  {adultMode && activeItem ? (
                    <KidAdultActiveDrop label={t("live:adultMode.dragActive", { defaultValue: "Hier ablegen: wird jetzt" })} />
                  ) : null}
                  {/* One physical object: its straight upper edge receives the
                      card, while the familiar video controls remain below. */}
                  {focusLayout ? (
                    /* One round symbol (night-moon principle): the activity's own
                       focus icon, or the talker bubble, opens the talker drawer. */
                    <button
                      type="button"
                      data-kid-focus-talk
                      onClick={(e) => { e.stopPropagation(); playControlTap(); setFocusTalkOpen(true); }}
                      aria-label={t("live:focus.talk", { activity: activeItem?.label ?? "" })}
                      className="elija-night-moon focus-ring relative z-30 mt-6 mb-[max(1rem,env(safe-area-inset-bottom))] flex h-20 w-20 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
                    >
                      <LucideDynamicIcon name={focusIcon ?? undefined} className="h-9 w-9 text-elija-foreground" aria-hidden fallback={<MessageCircle className="h-9 w-9 text-elija-foreground" aria-hidden />} />
                    </button>
                  ) : null}
                  {focusLayout ? null : (
                    <div className={cn("flex w-full flex-col items-center transition-[transform,opacity] duration-[600ms] ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none", focusShown && "pointer-events-none translate-y-16 opacity-0")}>
                      {renderMediaControls(true)}
                    </div>
                  )}
                  {completionFailed ? (
                    <p role="status" className="mt-2 text-center text-base font-semibold text-elija-foreground">
                      {t("live:kiosk.completionFailed")}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

          </div>

          {/* `flex-1` on the phone: the lighter panel colour runs all the way to
              the bottom edge, so there is no second dark strip below. */}
          <aside hidden={focusLayout || undefined} className={cn("relative flex flex-1 items-start bg-elija-panel p-4 transition-[transform,opacity] duration-[600ms] ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none md:h-dvh md:min-h-0 md:flex-none md:items-center md:p-10", focusShown && !focusLayout && "pointer-events-none translate-y-24 opacity-0 md:translate-x-full md:translate-y-0", focusLayout ? "min-h-[70dvh] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:min-h-0 md:basis-0 md:overflow-y-auto md:overscroll-contain" : "overflow-hidden")}>
            {focusLayout ? null : <OfflineDivider />}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 hidden h-40 bg-gradient-to-b from-elija-panel/0 to-elija-panel md:block" />
            {focusLayout ? null : (
            <div className="relative w-full md:h-full md:py-4">
              {/* Desktop vertical guide — mobile uses a plain horizontal
                  scroller, no backbone line, no opaque station plates. */}
              <div className="absolute left-[60px] top-0 hidden h-dvh w-px bg-elija-line md:block" />
              <div
                className="flex overflow-x-auto px-4 py-2 md:h-full md:flex-col md:overflow-y-auto md:px-0 md:py-0"
                aria-label="Next activities"
              >
                {/* `m-auto` centers the strip horizontally on portrait and
                    vertically on landscape while it is shorter than the
                    viewport, and yields to normal scrolling once it grows. */}
                <div className="m-auto flex flex-row items-center gap-4 md:w-full md:flex-col md:items-stretch md:gap-0 md:space-y-9">
                {adultMode ? (
                  <KidAdultQueue
                    items={adultQueueItems}
                    busyIds={adultBusyIds}
                    pendingInserts={adultPendingInserts}
                    imageUrlByConcept={imageUrlByConcept}
                    onAdd={openAdultAdd}
                    onRemove={adultRemove}
                    onMove={adultMove}
                    externalDnd
                  />
                ) : (
                <AnimatePresence initial={false}>

                  {visibleQueuedItems.map((item, index) => {
                    const sizes = [120, 90, 60, 60, 60];
                    const size = sizes[index] ?? 60;
                    // Same size as the Now label — image size alone shows order.
                    const labelClass = "text-2xl md:text-xl";
                    return (
                      <motion.button
                        type="button"
                        key={item.id}
                        data-kid-queue-index={index}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: Math.max(0.18, 0.96 - index * 0.22), y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        transition={{ duration: 0.22, ease: "easeOut" }}
                        whileTap={prefersReducedMotion ? undefined : { scale: 1.025, y: -2 }}
                        onClick={() => { const lp = linkedPromiseByItem.get(item.id); if (lp) openPromiseView(lp.id); else speakQueuedCard(index, item.label); }}
                        className={`${hasPromiseCard && index >= 2 ? "max-md:hidden " : ""}relative flex min-h-11 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70 md:grid md:grid-cols-[120px_1fr] md:items-center md:gap-6`}
                      >
                        <div className="relative md:justify-self-center">
                          {item.isRoutine ? (
                            <RoutineCard
                              item={item}
                              imageUrlByConcept={imageUrlByConcept}
                              size={size >= 120 ? "queued-lg" : size >= 90 ? "queued-md" : "queued-sm"}
                            />
                          ) : (
                            <div
                              className="glass-kid flex items-center justify-center rounded-2xl leading-none"
                              style={{
                                width: size,
                                height: size,
                                fontSize: size * 0.58,
                              }}
                            >
                              <KidConceptImage
                                src={imageUrlByConcept.get(item.conceptId)}
                                fallback={item.symbol}
                                className="h-full w-full rounded-2xl"
                                innerRoundedClassName="rounded-2xl"
                              />
                            </div>
                          )}
                          {/* Lock is a parent tool: queued cards look normal to the child. */}
                          {linkedPromiseByItem.has(item.id) ? (
                            <span className="pointer-events-none absolute -left-2 -top-2">
                              <WishStatusBadge kind="timer" />
                            </span>
                          ) : null}
                        </div>
                        <div
                          className={`font-semibold tracking-normal text-center md:text-left md:justify-self-start ${labelClass} max-w-[96px] truncate md:max-w-none md:overflow-visible md:whitespace-normal`}
                        >
                          <LocalizedLabel id={item.conceptId} text={item.label} />
                        </div>
                      </motion.button>
                    );
                  })}
                </AnimatePresence>
                )}
                {!adultMode ? (
                  <div className="sticky bottom-0 z-10 -mx-2 rounded-t-3xl px-2 pb-2 pt-2 backdrop-blur-md">
                    <KidPromiseStrip hideIds={hiddenPromiseIds} promises={wishPromises.list} imageUrlByConcept={imageUrlByConcept} familyId={liveFamilyId} onQueueNext={queuePromiseNext} />
                  </div>
                ) : null}
                {!adultMode && visibleQueuedItems.length === 0 && (
                  <div className="flex items-center gap-5 opacity-60">
                    <div className="glass-kid flex h-20 w-20 items-center justify-center rounded-2xl">
                      <KidConceptImage
                        src={imageUrlByConcept.get(safeSpaceFallback.id)}
                        fallback={<span className="text-4xl leading-none">{safeSpaceFallback.glyph}</span>}
                        className="h-full w-full rounded-2xl"
                        innerRoundedClassName="rounded-2xl"
                      />
                    </div>
                    <div className="text-2xl font-semibold tracking-normal">
                      {safeSpaceFallback.label}
                    </div>
                  </div>
                )}
                </div>
              </div>

            </div>
            )}
          </aside>
        </section>
        </KidAdultDndProvider>
      )}

      {/* Spoonfeeding — one step at a time, full screen. */}
      <KidMicroStepOverlay
        open={stepsOpen}
        steps={activeSteps}
        imageUrlByConcept={imageUrlByConcept}
        onClose={() => setStepsOpen(false)}
        onFinished={() => {
          // One checkmark, not two: the last step finishes the activity itself,
          // through the very same path as the big checkmark.
          trackEvent("kid_micro_steps_completed");
          setStepsOpen(false);
          completeActive();
        }}
        onSpeakStep={(label) => { if (label !== activeItem?.label) voice.announceNow(label); }}
        stepSeconds={microSteps?.modeByConceptKey[activeItem?.conceptId ?? ""]?.seconds ?? null}
        handsOff={microSteps?.modeByConceptKey[activeItem?.conceptId ?? ""]?.handsOff ?? false}
      />

      <KidDrawer open={focusTalkOpen && focusShown} onOpenChange={setFocusTalkOpen}>
        <KidDrawerContent overlayClassName="z-[130]" className={cn("z-[131] max-h-[88dvh] border-elija-line bg-elija-void text-elija-foreground", adultMode && "border-4 border-elija-adult")}>
          <div className="flex items-center justify-between gap-3 px-4 pt-2 md:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <TalkHeaderBadge
                label={activeItem?.label ?? ""}
                icon={<LucideDynamicIcon name={focusIcon ?? undefined} className="h-8 w-8" aria-hidden fallback={<MessageCircle className="h-8 w-8" fill="currentColor" aria-hidden />} />}
                onProEnter={adultMode ? undefined : enterAdultMode}
                proActive={adultMode}
              />
              {adultMode ? <ProExitBadge onExit={() => setAdultMode(false)} /> : null}
              <KidDrawerTitle className="sr-only">{activeItem?.label ?? ""}</KidDrawerTitle>
            </div>
            <button type="button" onClick={() => { playControlTap(); setFocusTalkOpen(false); }} aria-label={t("live:focus.close")} className="focus-ring flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-elija-foreground/10 text-elija-foreground">
              <X className="h-8 w-8" aria-hidden />
            </button>
          </div>
          <div data-kid-focus className="w-full overflow-y-auto p-4 md:p-8">
            {focusNextWish ? (
              <div data-kid-focus-next className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-elija-line bg-elija-panel px-4 text-base font-semibold text-elija-foreground">
                <span className="text-elija-foreground/80">{t("live:focus.next")}</span>
                <span>{focusNextWish.label}</span>
              </div>
            ) : null}
            <KidFocusPanel
                  keys={focusKeys}
                  sources={focusSources}
                  pictures={talkPictures}
                  adultMode={adultMode}
                  playingNow={voice.playback.phase === "playing"}
                  onSpeak={(tile) => {
                    voice.prime();
                    trackEvent("kid_talk_phrase_spoken", { phrase: tile.key, area: "focus" });
                    if (tile.kind === "wish") {
                      // Same path as the talker wish tile → parent chat gets "Als Nächstes einplanen".
                      if (answerPromisedWish({ label: tile.label })) return undefined;
                      const wish = decideTalkWish(tile.label);
                      setFocusSpokenWishes((prev) => [...new Set([...prev, tile.label.trim().toLowerCase()])]);
                      return wish ? voice.speakChildIntent(wish.intent, wish.label) : undefined;
                    }
                    return voice.speakTalkPhrase(tile.key as never, { overrideText: tile.spoken, source: "talker" } as never);
                  }}
                  onAdd={focusLinks.add}
                  onRemove={focusLinks.remove}
                  onReorder={focusLinks.reorder}
                  onEdit={(tile) => setFocusEditKey(tile.key)}
                />
          </div>
        </KidDrawerContent>
      </KidDrawer>
      <TalkSymbolsDrawer open={Boolean(focusEditKey)} editKey={focusEditKey} onOpenChange={(o) => { if (!o) setFocusEditKey(null); }} />

      <NightTalker
        open={nightTalkOpen && isNightMode}
        onOpenChange={setNightTalkOpen}
        onSpeakPhrase={(id) => voice.speakTalkPhrase(id as never, { overrideText: talkWordings[id] })}
        onSpeakWish={(label) => voice.speakChildIntent("want", label)}
        pictures={talkPictures}
        slotPrefs={talkSlotPrefs}
        wordings={talkWordings}
        foodTiles={talkDynamic.food}
        onSpeakCustom={(slotKey, text) => voice.speakTalkPhrase(slotKey as never, { overrideText: text })}
        playingNow={voice.playback.phase === "playing"}
        onProEnter={enterAdultMode}
        proActive={adultMode}
      />
      <KidTalkDrawer
        onProExit={() => setAdultMode(false)}
        onProEnter={enterAdultMode}
        pictures={talkPictures}
        picturesKnown={talkPicturesKnown}

        wordings={talkWordings}
        open={talkOpen}
        onOpenChange={(open) => {
          setTalkOpen(open);
          if (!open) setPauseTalkOpen(false);
        }}
        onSpeak={(id, options) =>
          // Same sentence for eye and ear: the local cache is keyed by text, so
          // handing the family's wording over keeps the first tap silent-free.
          voice.speakTalkPhrase(id, { overrideText: talkWordings[id], ...options })
        }
        onRepeatLast={voice.repeatLastTalk}
        playingNow={voice.playback.phase === "playing"}
        dynamicTiles={talkDynamic}
        dynamicFailed={talkDynamicFailed}
        onSpeakWish={async ({ area, key, label }) => {
          // The child's own voice + a message to the parents, same path as the
          // rest of the talker. Food additionally lands in the food diary once.
          if (area === "topic") {
            // A theme is something to TALK ABOUT, not to have — it travels the
            // curated-sentence path, so the family's own wording is spoken.
            const slotKey = `talk.topic.${key}`;
            await voice.speakTalkPhrase(slotKey as never, {
              overrideText:
                talkWordings[slotKey]
                || talkDynamicSentence("topic", label, i18n.language?.startsWith("en") ? "en" : "de"),
            });
            return;
          }
          if (area !== "food" && answerPromisedWish({ label })) return;
          await voice.speakChildIntent("want", label);
          if (area !== "food") return;
          try {
            const accessToken = await getFreshAccessToken();
            if (accessToken) await logFoodTap({ data: { accessToken, tagKey: key } });
          } catch {
            /* the child's screen never shows a logging error */
          }
        }}
        onOpenWish={() => {
          void ensureChoiceCatalogue();
        }}
        renderWish={({ back, close }) => renderTalkWish(back, close)}
        slotPrefs={talkSlotPrefs}
        customTiles={talkCustomTiles}
        proMode={adultMode}
        proSaving={talkBoard.saving}
        onProSetHidden={talkBoard.setHidden}
        onProReorder={talkBoard.setOrder}
        onProAddPhrase={(areaId, text) =>
          talkBoard.addPhrase(areaId, text, i18n.language?.startsWith("en") ? "en" : "de")
        }
        onSpeakCustom={(slotKey, text) =>
          // An own sentence travels the same closed path as a fixed one: the
          // stored wording is spoken, nothing is composed on the fly.
          voice.speakTalkPhrase(slotKey as never, { overrideText: text })
        }
      />

      <KidPauseActions
        open={pauseTalkOpen}
        onOpenChange={setPauseTalkOpen}
        mode={activeChildChoiceMode}
        mediaControls={renderMediaControls()}
        hasSteps={activeStepVisibility !== "none"}
        onFlow={openFlowDrawer}
        onChoice={() => void openChoiceDrawer("replace")}
        onDelay={delayActive}
        onSteps={openMicroSteps}
        onTalk={() => setTalkOpen(true)}
        onCallParents={callParents}
        pictures={talkPictures}
        picturesKnown={talkPicturesKnown}
      />


      {autoLogAsk ? (
        <AutoLogDrawer
          open
          kind={autoLogAsk.kind}
          plannedDayItemId={autoLogAsk.itemId}
          activityLabel={autoLogAsk.label}
          pictures={talkPictures}
          compactFood={talkSlotPrefs["area.food"]?.compactTiles === true}
          fromChild
          idleCloseSeconds={autoLogAsk.idleCloseSeconds}
          onSpeakOption={(option, state) => {
            /* Every tap is the child speaking: "Ich habe Pizza gegessen." —
               tapping again takes the sentence back out loud. */
            /* Spoken, never filed twice: the log pill under the card IS the
               record, so the answer is not stored as a chat sentence as well. */
            // Kid View muted: the eating answers stay silent too.
            if (!voice.enabled) return Promise.resolve(true);
            if (autoLogAsk.kind === "medication") {
              return voice.speakChildIntent(
                state === "on" ? "tookMedicine" : "notTookMedicine",
                option.label,
                false,
              );
            }
            const drink = Boolean((option as { isDrink?: boolean }).isDrink);
            return voice.speakChildIntent(
              state === "on" ? (drink ? "drank" : "ate") : drink ? "notDrank" : "notAte",
              option.label,
              false,
            );
          }}
          onOpenChange={(open) => {
            if (open) return;
            setAutoLogAsk(null);
            // Only now does the bear say what comes next — queued behind the
            // child's last food sentence plus the calm announce pause.
            releaseSpeechStage();
          }}
        />
      ) : null}

      {adultAddOpen ? (
        <KidChoiceDrawer
          open
          unlimited
          onOpenChange={setAdultAddOpen}
          concepts={choiceCatalogue?.concepts ?? []}
          stats={choiceCatalogue?.stats ?? []}
          imageUrlByConcept={imageUrlByConcept}
          coverByTag={choiceCatalogue?.coverByTag}
          coverModeByTag={choiceCatalogue?.coverModeByTag}
          labelByTag={choiceCatalogue?.labelByTag}
          loading={choiceCatalogueLoading}
          onChoose={(conceptId) => adultInsert(conceptId)}
          onCreateNew={({ label, tag }) => {
            setAdultAddOpen(false);
            setAdultCreateRequest({ key: Date.now(), label, tags: tag ? [tag] : [] });
          }}
          onExitPro={() => {
            setAdultMode(false);
            setAdultAddOpen(false);
          }}
          title={t("live:adultMode.addTitle", { defaultValue: "Was kommt als Nächstes?" })}
        />
      ) : null}
      {adultCreateRequest ? (
        /* Second door into the SAME activity editor parent Live uses. */
        <ActivityEditorHost
          conceptId={null}
          aboveKidView
          createKey={adultCreateRequest.key}
          createInitialLabel={adultCreateRequest.label}
          createInitialTags={adultCreateRequest.tags}
          onClose={() => setAdultCreateRequest(null)}
          onCreated={(created) => {
            adultInsertConcept({
              id: created.conceptId,
              label: created.label,
              minDurationSeconds: created.defaultMinDurationSeconds,
              estimatedDurationMinutes: created.defaultEstimatedDurationMinutes,
            });
            void ensureChoiceCatalogue(true);
            /* Editor stays open for the picture step, like in parent Live. */
          }}
        />
      ) : null}
      {/* Talker "Ich möchte …": the child ASKS — speaks + tells the parents,
          never touches the plan (that stays Flow / parents). */}
      <KidChoiceDrawer
        open={choiceOpen}
        onOpenChange={setChoiceOpen}
        concepts={
          choicePurpose === "flow"
            ? selectableFlowConcepts(choiceCatalogue?.concepts ?? [])
            : choiceCatalogue?.concepts ?? []
        }
        stats={choiceCatalogue?.stats ?? []}
        imageUrlByConcept={imageUrlByConcept}
        coverByTag={choiceCatalogue?.coverByTag}
        coverModeByTag={choiceCatalogue?.coverModeByTag}
        labelByTag={choiceCatalogue?.labelByTag}
        hiddenTags={choiceCatalogue?.hiddenTags}
        preselected={choicePurpose === "flow"}
        flat={choicePurpose === "flow"}
        loading={choiceCatalogueLoading}
        busy={choiceBusy}
        retry={choiceFailed}
        onChoose={chooseInstead}
        title={choicePurpose === "flow" ? t("live:kidChoice.flowTitle") : undefined}
      />

      <KidThemeDrawer
        open={themeOpen}
        onOpenChange={setThemeOpen}
        tiles={themeTiles}
        loading={themeTilesLoading || themeTilesConceptKey !== activeConceptKey}
        busy={themeBusy}
        pendingSetId={themePendingSetId}
        onPick={pickKidTheme}
      />

      <Link to="/admin" className="sr-only">
        Parent admin
      </Link>
    </main>
    </>
  );
}


/* ================================================================== */
/* Sub-components                                                     */
/* ================================================================== */

function ActivePlannerCard({
  item,
  fallbackLabel,
  fallbackGlyph,
  imageUrl,
  imageStoragePath,

  imageUrlByConcept,
  phase,
  cardRef,
  runtimePhaseRef,
  timerLocked,
  isLocked,
  dropThreshold,
  insertDistance,
  autoCompleting,
  reducedMotion,
  focused = false,
  compact = false,
  onDragStateChange,
  onDragStartAllowed,
  onDragCancel,
  onTimerRejectedDrag,
  onComplete,
  onCompleteAnimationDone,
  onTap,
  vetoSlot,
}: {
  item: PlannerQueueItem | undefined;
  fallbackLabel: string;
  fallbackGlyph: string;
  imageUrl?: string;
  imageStoragePath?: string;

  imageUrlByConcept: Map<string, string>;
  phase: PlannerRuntimePhase;
  cardRef: RefObject<HTMLDivElement | null>;
  runtimePhaseRef: RefObject<PlannerRuntimePhase>;
  timerLocked: boolean;
  isLocked: boolean;
  dropThreshold: number;
  insertDistance: number;
  autoCompleting: boolean;
  reducedMotion: boolean;
  /** Focus Mode: the picture zooms toward the left/bottom (tablet/desktop). */
  focused?: boolean;
  /** Phone Focus after scrolling: small docked picture. */
  compact?: boolean;
  onDragStateChange: (isActive: boolean) => void;
  onDragStartAllowed: () => void;
  onDragCancel: () => void;
  onTimerRejectedDrag?: () => void;
  onComplete: () => void;
  onCompleteAnimationDone: () => void;
  onTap: () => void;
  /** Rendered inside the card box (top-right corner). */
  vetoSlot?: ReactNode;

}) {
  const label = item?.label ?? fallbackLabel;
  const glyph = item?.symbol ?? fallbackGlyph;
  /* The 256 px list thumbnail stays on screen while the sharp copy is minted,
     so the card never flashes empty; 460 px is the card's widest CSS size. */
  const sharpImageUrl = useSymbolImageVariant(imageStoragePath, 460);
  const [pressed, setPressed] = useState(false);
  /* A drag toward the slot is never a tap: no zoom, no announcement. */
  const draggedRef = useRef(false);
  const cardMotionState = resolveKidCardMotionState({
    pressed,
    dragging: phase === "dragging",
    inserting: phase === "completing",
  });

  const canReceiveGesture =
    !focused && !isLocked && phase !== "hydrating" && phase !== "resetting" && phase !== "night";

  function handleDragStart() {
    draggedRef.current = true;
    if (isLocked) return;
    if (runtimePhaseRef.current !== "idle") return;
    setPressed(false);
    onDragStartAllowed();
  }

  function handleDrag(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (isLocked) return;
    if (runtimePhaseRef.current !== "dragging") return;
    /* The flap opens a little BEFORE the real drop threshold, so the child sees
       where the card wants to go while they are still moving. */
    onDragStateChange(!timerLocked && isNearSlot(info.offset.y, dropThreshold));
  }


  function handleDragEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (isLocked) {
      onDragStateChange(false);
      onDragCancel();
      return;
    }
    if (runtimePhaseRef.current !== "dragging") return;
    if (timerLocked || info.offset.y < dropThreshold) {
      // Telemetry: only the timer-locked rejection is "interesting" — a
      // partial drag with no lock just means the kid changed their mind.
      if (timerLocked && info.offset.y >= dropThreshold) {
        onTimerRejectedDrag?.();
      }
      onDragStateChange(false);
      onDragCancel();
      return;
    }
    onComplete();

  }

  return (
    <motion.div
      ref={cardRef}
      drag={canReceiveGesture ? "y" : false}
      dragElastic={timerLocked ? 0.04 : 0.16}
      dragSnapToOrigin
      dragConstraints={{ top: -24, bottom: timerLocked ? 56 : Math.max(260, insertDistance) }}
      dragTransition={{ bounceStiffness: timerLocked ? 560 : 360, bounceDamping: 28 }}
      initial={{ y: 0, scale: 0.96, opacity: 0 }}
      animate={
        phase === "completing"
          ? { y: insertDistance, scale: 0.96, opacity: 1 }
          : autoCompleting && phase === "dragging"
            ? { y: Math.round(dropThreshold * 0.68), scale: 1, opacity: 1 }
            : cardMotionState === "pressed"
              ? { y: reducedMotion ? 0 : -3, scale: reducedMotion ? 1.006 : 1.018, opacity: 1 }
              : { y: 0, scale: 1, opacity: 1 }
      }
      exit={{ scale: 0.96, opacity: 0 }}
      transition={{
        duration: reducedMotion ? 0.06 : phase === "completing" ? 0.48 : 0.22,
        ease: [0.22, 1, 0.36, 1],
      }}
      whileDrag={{ scale: timerLocked ? 0.99 : 1 }}
      onAnimationComplete={() => {
        if (runtimePhaseRef.current === "completing") onCompleteAnimationDone();
      }}
      onPointerDown={() => {
        draggedRef.current = false;
        if (isLocked) return;
        setPressed(true);
        /* Unlock + preload only. The peel sound belongs to the drag start, so
           merely touching the card stays silent. */
        void primeElijaAudio();
      }}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onLostPointerCapture={() => setPressed(false)}
      onTap={(event) => {
        if (draggedRef.current || runtimePhaseRef.current !== "idle") return;
        const target = event.target as Element | null;
        // Delete, micro steps and other card buttons never start Focus.
        if (target?.closest?.("button, a, [role=button]")) return;
        onTap?.();
      }}

      onDragStart={handleDragStart}
      onDrag={handleDrag}
      onDragEnd={handleDragEnd}
      data-kid-card-motion={cardMotionState}
      data-kid-focused={focused ? "true" : "false"}
      className={`w-full text-center transition-[max-width] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${focused ? `${compact ? "max-w-[16vh]" : "max-w-[min(84vw,58dvh)]"} md:max-w-[min(54vw,52dvh)]` : "max-w-[min(460px,44vh)]"} ${isLocked ? "cursor-not-allowed" : "touch-none"}`}
      aria-label={isLocked ? `${label} — locked by parent` : label}
    >
      {item?.isRoutine ? (
        <div className="relative">
          <div data-kid-card-face>
            <RoutineCard item={item} imageUrlByConcept={imageUrlByConcept} size="active" />
          </div>
          {vetoSlot}
        </div>
      ) : (
        <div
          data-kid-active-card
          data-kid-card-face
          className={`glass-kid relative flex aspect-square h-auto min-h-0 w-full items-center justify-center rounded-[32px] text-[clamp(7rem,22vh,13rem)] leading-none transition-[max-width,max-height] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none md:h-auto md:w-full ${focused ? `${compact ? "max-h-[16vh] max-w-[16vh]" : "max-h-[min(84vw,58dvh)] max-w-[min(84vw,58dvh)]"} md:max-h-[min(54vw,52dvh)] md:max-w-[min(54vw,52dvh)]` : "max-h-[460px] max-w-[460px] md:max-w-[min(460px,44vh)]"}`}
        >
          <KidConceptImage
            src={sharpImageUrl ?? imageUrl}
            fallback={glyph}
            className="h-full w-full rounded-[32px]"
            innerRoundedClassName="rounded-[32px]"
          />
          {vetoSlot}
        </div>
      )}
      <h1 className="mt-3 text-2xl font-semibold tracking-normal md:mt-4 md:text-xl"><LocalizedLabel id={item?.conceptId ?? null} text={label} /></h1>
    </motion.div>
  );
}



