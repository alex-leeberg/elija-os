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
import { Link } from "@tanstack/react-router";
import { AdminAuthGate } from "@/components/auth/AdminAuthGate";

import { AnimatePresence, motion, type PanInfo, type Variants } from "framer-motion";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";

import { Lock } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";

import { KidConceptImage } from "@/components/kid/KidConceptImage";
import { KidOverlayExitButton } from "@/components/kid/KidOverlayExitButton";
import { RoutineCard } from "@/components/planner/RoutineCard";
import {
  playSuccessPing,
  playTimerUnlockChime,
  playVelcroDrag,
  primeElijaAudio,
} from "@/lib/audio/elijaAudio";
import { useLiveState } from "@/lib/live/LiveStateProvider";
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
import { plannerQueueSignature } from "@/lib/sync/plannerQueueSignature";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { completePlannedItemFn } from "@/server/plannerSync.functions";
import {
  recordKidPlannerEventFn,
  type KidPlannerEventInput,
} from "@/lib/kidAnalytics.functions";



type PlannerRuntimePhase = "hydrating" | "idle" | "dragging" | "completing" | "resetting" | "night";

const activeCardVariants: Variants = {
  enter: { y: 0, scale: 0.96, opacity: 0 },
  ready: { y: 0, scale: 1, opacity: 1 },
  complete: { y: 260, scale: 0.8, opacity: 0 },
  exit: { scale: 0.9, opacity: 0 },
};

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

function KidPlannerCanvasGated({ embedded = false, onExit }: KidPlannerCanvasProps) {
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

  /* ------------------------------------------------------------------ */
  /* Image URL map — built directly from LiveState (no IDB / blob cache)*/
  /* ------------------------------------------------------------------ */
  const imageUrlByConcept = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of liveMatrixAssets ?? []) {
      const url = m.asset?.signedUrl;
      if (!url) continue;
      if (m.conceptId) map.set(m.conceptId, url);
      if (m.conceptKey) map.set(m.conceptKey, url);
    }
    return map;
  }, [liveMatrixAssets]);

  /* ------------------------------------------------------------------ */
  /* Planner state (visual reducer; not persisted client-side)          */
  /* ------------------------------------------------------------------ */
  const initialQueue = livePlannerQueueToday ?? [];
  const [plannerState, dispatchPlanner] = useReducer(
    plannerReducer,
    createPlannerState(
      shapeQueueForKidView(initialQueue, kidViewRoutineDisplay),
      safeSpaceFallback,
    ),
  );
  const activeItem = getActiveItem(plannerState);
  const queuedItems = getQueuedItems(plannerState);
  const plannerStateRef = useRef(plannerState);
  useEffect(() => {
    plannerStateRef.current = plannerState;
  }, [plannerState]);

  /* ------------------------------------------------------------------ */
  /* Runtime UI state                                                   */
  /* ------------------------------------------------------------------ */
  const [now, setNow] = useState(() => Date.now());
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const unlockedChimeForItem = useRef<string | null>(null);
  const dropThreshold = 140;
  const [isDropZoneActive, setIsDropZoneActive] = useState(false);
  const [runtimePhase, setRuntimePhase] = useState<PlannerRuntimePhase>("hydrating");
  const [plannerEpoch, setPlannerEpoch] = useState(0);
  const [promotingItemId, setPromotingItemId] = useState<string | null>(null);
  const [isTimerUnlockedPulse, setIsTimerUnlockedPulse] = useState(false);
  const [isNightMode, setIsNightMode] = useState(false);
  const nightModeAfterCompletion = useRef(false);
  const hasHydratedPlanner = useRef(false);
  const runtimePhaseRef = useRef<PlannerRuntimePhase>("hydrating");
  const wakeResetDoneForMinute = useRef<string | null>(null);
  const lastHydratedQueueSigRef = useRef<string | null>(null);

  const visibleQueuedItems = useMemo(
    () => queuedItems.filter((item) => item.id !== activeItem?.id && item.id !== promotingItemId),
    [activeItem?.id, promotingItemId, queuedItems],
  );
  const timerProgress = getTimerProgress(plannerState, now);
  const timerLocked = isTimerLocked(plannerState, now);
  const isNightModeEnabled = nightModeSettings.enabled;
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
    if (livePlannerQueueToday === null) return; // still loading
    const shaped = shapeQueueForKidView(livePlannerQueueToday, kidViewRoutineDisplay);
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
  }, [livePlannerQueueToday, kidViewRoutineDisplay, safeSpaceFallback]);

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
  /* Completion mutation — direct admin-auth server-fn, no outbox       */
  /* ------------------------------------------------------------------ */
  const completePlannedItem = useServerFn(completePlannedItemFn);

  /* ------------------------------------------------------------------ */
  /* Live analytics — fire-and-forget. Never throws into the UI.        */
  /* ------------------------------------------------------------------ */
  const recordKidEvent = useServerFn(recordKidPlannerEventFn);
  const PLANNED_ITEM_UUID = useMemo(() => /^[0-9a-f-]{36}$/i, []);
  const dispatchKidEvent = useCallback(
    (
      eventType: KidPlannerEventInput["eventType"],
      item?: PlannerQueueItem | null,
    ) => {
      const payload: KidPlannerEventInput = {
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
      void recordKidEvent({ data: payload }).catch(() => {
        /* telemetry is best-effort */
      });
    },
    [recordKidEvent, PLANNED_ITEM_UUID],
  );

  // Fire `activity_started` on each transition into a new active item.
  const lastStartedActiveIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!hasHydratedPlanner.current) return;
    const id = activeItem?.id ?? null;
    if (!id || id === lastStartedActiveIdRef.current) return;
    if (!PLANNED_ITEM_UUID.test(id)) {
      lastStartedActiveIdRef.current = id;
      return;
    }
    lastStartedActiveIdRef.current = id;
    dispatchKidEvent("activity_started", activeItem ?? null);
  }, [activeItem, dispatchKidEvent, PLANNED_ITEM_UUID]);

  const recordCompletion = useCallback(
    async (item: PlannerQueueItem | undefined) => {
      if (!item) return;
      // The id we hold IS the planned_day_items.id (UUID) — same source the
      // admin Live view writes back to. Local-id rows would have been
      // shaped out by `shapeQueueForKidView`, but guard anyway.
      if (!PLANNED_ITEM_UUID.test(item.id)) return;
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken) return;
        await completePlannedItem({
          data: { accessToken, plannedDayItemId: item.id },
        });
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[KidView] completion failed", err);
      }
    },
    [completePlannedItem, PLANNED_ITEM_UUID],
  );


  /* ------------------------------------------------------------------ */
  /* Drag-to-complete                                                    */
  /* ------------------------------------------------------------------ */
  function completeActive() {
    if (runtimePhase !== "idle" && runtimePhase !== "dragging") return;
    if (activeItem?.isLocked) {
      // Parent has locked this item — refuse to complete (silent).
      setIsDropZoneActive(false);
      setRuntimePhase("idle");
      return;
    }
    nightModeAfterCompletion.current = isNightModeEnabled && visibleQueuedItems.length === 0;
    setPromotingItemId(visibleQueuedItems[0]?.id ?? null);
    setRuntimePhase("completing");
    playSuccessPing();
    setIsDropZoneActive(false);
  }

  function finishCompletionAnimation() {
    if (runtimePhase !== "completing") return;
    void recordCompletion(activeItem);
    dispatchPlanner({ type: "completeActive", now: Date.now() });
    if (nightModeAfterCompletion.current) setIsNightMode(true);
    setPlannerEpoch((epoch) => epoch + 1);
    setPromotingItemId(null);
    setIsDropZoneActive(false);
    setRuntimePhase(nightModeAfterCompletion.current ? "night" : "idle");
  }

  /* ------------------------------------------------------------------ */
  /* Local-only "reset for testing" — dev/QA convenience.               */
  /* Visual rewind: marks state back to active/next/later without       */
  /* touching the server. Next live snapshot re-asserts the truth.      */
  /* ------------------------------------------------------------------ */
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


  // Night-mode wake-up reset.
  useEffect(() => {
    if (!isNightMode) return;
    const wakeInterval = window.setInterval(() => {
      const minute = new Date().toTimeString().slice(0, 5);
      if (minute !== nightModeSettings.wakeUpTime || wakeResetDoneForMinute.current === minute) {
        return;
      }
      wakeResetDoneForMinute.current = minute;
      resetPlannerForTesting();
      setIsNightMode(false);
    }, 1000);
    return () => window.clearInterval(wakeInterval);
  }, [isNightMode, nightModeSettings.wakeUpTime, resetPlannerForTesting]);

  // Hidden "wake from night mode" tap target (3 taps within 900ms).
  const hiddenWakeTapCount = useRef(0);
  const hiddenWakeTapTimer = useRef<number | null>(null);
  function registerHiddenWakeTap() {
    hiddenWakeTapCount.current += 1;
    if (hiddenWakeTapTimer.current) window.clearTimeout(hiddenWakeTapTimer.current);
    hiddenWakeTapTimer.current = window.setTimeout(() => {
      hiddenWakeTapCount.current = 0;
    }, 900);
    if (hiddenWakeTapCount.current < 3) return;
    hiddenWakeTapCount.current = 0;
    resetPlannerForTesting();
    setIsNightMode(false);
  }

  /* ------------------------------------------------------------------ */
  /* Render branches                                                    */
  /* ------------------------------------------------------------------ */
  const isInitialLoad =
    livePlannerQueueToday === null && (liveStatus === "loading" || liveStatus === "idle");
  if (isInitialLoad) {
    return (
      <CalmStartupFallback
        imageUrl={imageUrlByConcept.get(safeSpaceFallback.id)}
        glyph={safeSpaceFallback.glyph}
      />
    );
  }

  return (
    <main className="elija-kiosk-shell bg-elija-void text-elija-foreground">
      <button
        type="button"
        onClick={resetPlannerForTesting}
        className="absolute right-2 top-14 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-elija-line bg-elija-panel text-sm opacity-10 transition-opacity hover:opacity-50 focus:opacity-50"
        aria-label="Reset planner test queue"
      >
        ↻
      </button>
      {/* Universal visible kiosk exit. Standalone → navigate to admin Live;
          embedded → host closes the Kid overlay. Both gated by the 8-tap
          / 8-second `useKioskExitGesture` inside the button. */}
      <KidOverlayExitButton
        onExit={onExit ?? (() => { window.location.assign("/admin/live"); })}
      />

      {isNightMode ? (
        <NightModeScene
          type={nightModeSettings.enabledType}
          onHiddenWakeTap={registerHiddenWakeTap}
        />
      ) : (
        <section
          className="flex min-h-screen flex-col md:grid md:h-screen md:grid-cols-[3fr_2fr] md:overflow-hidden"
          aria-label="Elija visual planner"
        >
          <div className="relative flex min-h-[60vh] flex-col items-center justify-start p-4 pt-6 pb-24 md:h-screen md:min-h-0 md:p-10 md:pb-28">
            <div className="flex w-full flex-1 flex-col items-center justify-start pt-2 md:pt-6">
              <div className="flex w-full justify-center">
                <AnimatePresence mode="wait" initial={false}>
                  <ActivePlannerCard
                    key={`${plannerEpoch}:${activeItem?.id ?? "safe-space"}`}
                    item={activeItem}
                    fallbackLabel={safeSpaceFallback.label}
                    fallbackGlyph={safeSpaceFallback.glyph}
                    imageUrl={activeItem ? imageUrlByConcept.get(activeItem.conceptId) : undefined}
                    imageUrlByConcept={imageUrlByConcept}
                    phase={runtimePhase}
                    runtimePhaseRef={runtimePhaseRef}
                    timerLocked={timerLocked}
                    isLocked={Boolean(activeItem?.isLocked)}
                    timerPieStyle={timerPieStyle}
                    isTimerUnlockedPulse={isTimerUnlockedPulse}
                    dropThreshold={dropThreshold}
                    onTimerPulseEnd={() => setIsTimerUnlockedPulse(false)}
                    onDragStateChange={setIsDropZoneActive}
                    onDragStartAllowed={() => setRuntimePhase("dragging")}
                    onDragCancel={() => setRuntimePhase("idle")}
                    onTimerRejectedDrag={() => dispatchKidEvent("timer_rejected_drag", activeItem ?? null)}
                    onComplete={completeActive}
                    onCompleteAnimationDone={finishCompletionAnimation}

                  />
                </AnimatePresence>
              </div>
            </div>

            <div
              ref={dropZoneRef}
              className={`absolute bottom-4 left-1/2 flex h-[60px] w-4/5 -translate-x-1/2 items-center justify-center rounded-2xl border-[3px] transition-colors md:bottom-8 ${
                isDropZoneActive
                  ? "border-elija-safe bg-elija-safe/10"
                  : "border-dashed border-elija-line bg-elija-panel"
              }`}
              aria-label="Complete activity drop zone"
            >
              <div className="text-3xl leading-none text-elija-foreground/70">⌄</div>
            </div>
          </div>

          <aside className="relative flex items-start overflow-hidden border-t border-elija-line bg-elija-panel p-4 md:h-screen md:min-h-0 md:border-l md:border-t-0 md:p-10">
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 hidden h-40 bg-gradient-to-b from-elija-panel/0 to-elija-panel md:block" />
            <div className="relative w-full md:py-4">
              {/* Desktop vertical guide — mobile uses a plain horizontal
                  scroller, no backbone line, no opaque station plates. */}
              <div className="absolute left-[60px] top-0 hidden h-screen w-px bg-elija-line md:block" />
              <div
                className="flex flex-row items-center gap-4 overflow-x-auto px-4 py-2 md:flex-col md:items-stretch md:gap-0 md:space-y-9 md:px-0 md:py-0"
                aria-label="Next activities"
              >
                <AnimatePresence initial={false}>
                  {visibleQueuedItems.map((item, index) => {
                    const sizes = [120, 90, 60, 60, 60];
                    const size = sizes[index] ?? 60;
                    const lockSize = Math.max(24, Math.round(size * 0.42));
                    const labelClass =
                      index === 0
                        ? "text-sm md:text-[28px]"
                        : index === 1
                          ? "text-sm md:text-[24px]"
                          : "text-xs md:text-[20px]";
                    return (
                      <motion.div
                        key={item.id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: Math.max(0.18, 0.96 - index * 0.22), y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        transition={{ duration: 0.22, ease: "easeOut" }}
                        className="relative flex shrink-0 flex-col items-center justify-center gap-1 md:grid md:grid-cols-[120px_1fr] md:items-center md:gap-6"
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
                              className="flex items-center justify-center rounded-2xl border border-elija-line bg-elija-symbol leading-none"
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
                          {item.isLocked && (
                            <div
                              className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-elija-void/35"
                              aria-label="Locked by parent"
                            >
                              <Lock
                                className="text-white drop-shadow"
                                style={{ width: lockSize, height: lockSize }}
                                strokeWidth={2.5}
                              />
                            </div>
                          )}
                        </div>
                        <div
                          className={`font-semibold tracking-normal text-center md:text-left md:justify-self-start ${labelClass} max-w-[88px] truncate md:max-w-none md:overflow-visible md:whitespace-normal`}
                        >
                          {item.label}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
                {visibleQueuedItems.length === 0 && (
                  <div className="flex items-center gap-5 opacity-60">
                    <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-elija-line bg-elija-symbol">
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
          </aside>
        </section>
      )}

      <Link to="/admin" className="sr-only">
        Parent admin
      </Link>
    </main>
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
  imageUrlByConcept,
  phase,
  runtimePhaseRef,
  timerLocked,
  isLocked,
  timerPieStyle,
  isTimerUnlockedPulse,
  dropThreshold,
  onTimerPulseEnd,
  onDragStateChange,
  onDragStartAllowed,
  onDragCancel,
  onTimerRejectedDrag,
  onComplete,
  onCompleteAnimationDone,
}: {
  item: PlannerQueueItem | undefined;
  fallbackLabel: string;
  fallbackGlyph: string;
  imageUrl?: string;
  imageUrlByConcept: Map<string, string>;
  phase: PlannerRuntimePhase;
  runtimePhaseRef: RefObject<PlannerRuntimePhase>;
  timerLocked: boolean;
  isLocked: boolean;
  timerPieStyle: CSSProperties;
  isTimerUnlockedPulse: boolean;
  dropThreshold: number;
  onTimerPulseEnd: () => void;
  onDragStateChange: (isActive: boolean) => void;
  onDragStartAllowed: () => void;
  onDragCancel: () => void;
  onTimerRejectedDrag?: () => void;
  onComplete: () => void;
  onCompleteAnimationDone: () => void;

}) {
  const label = item?.label ?? fallbackLabel;
  const glyph = item?.symbol ?? fallbackGlyph;
  const canReceiveGesture =
    !isLocked && phase !== "hydrating" && phase !== "resetting" && phase !== "night";

  function handleDragStart() {
    if (isLocked) return;
    if (runtimePhaseRef.current !== "idle") return;
    onDragStartAllowed();
  }

  function handleDrag(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (isLocked) return;
    if (runtimePhaseRef.current !== "dragging") return;
    onDragStateChange(!timerLocked && info.offset.y >= dropThreshold);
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
      drag={canReceiveGesture ? "y" : false}
      dragElastic={timerLocked ? 0.04 : 0.16}
      dragSnapToOrigin
      dragConstraints={{ top: -24, bottom: timerLocked ? 56 : 260 }}
      dragTransition={{ bounceStiffness: timerLocked ? 560 : 360, bounceDamping: 28 }}
      variants={activeCardVariants}
      initial="enter"
      animate={phase === "completing" ? "complete" : "ready"}
      exit="exit"
      transition={{ duration: phase === "completing" ? 0.18 : 0.22, ease: "easeOut" }}
      whileDrag={{ scale: timerLocked ? 0.99 : 1.01 }}
      onAnimationComplete={(definition) => {
        if (definition === "complete") onCompleteAnimationDone();
      }}
      onPointerDown={() => {
        if (isLocked) return;
        primeElijaAudio();
        playVelcroDrag();
      }}
      onDragStart={handleDragStart}
      onDrag={handleDrag}
      onDragEnd={handleDragEnd}
      className={`text-center ${isLocked ? "cursor-not-allowed" : "touch-none"}`}
      aria-label={isLocked ? `${label} — locked by parent` : label}
    >
      {item?.isRoutine ? (
        <div className="relative">
          <RoutineCard item={item} imageUrlByConcept={imageUrlByConcept} size="active" />
        </div>
      ) : (
        <div
          className="relative flex aspect-square h-[42vh] max-h-[460px] min-h-[260px] w-[min(72vw,54vh)] max-w-[460px] items-center justify-center rounded-[32px] bg-elija-symbol text-[clamp(7rem,22vh,13rem)] leading-none md:h-[46vh] md:w-auto md:min-h-[320px]"
        >
          <KidConceptImage
            src={imageUrl}
            fallback={glyph}
            className="h-full w-full rounded-[32px]"
            innerRoundedClassName="rounded-[32px]"
          />
        </div>
      )}
      <h1 className="mt-3 text-2xl font-semibold tracking-normal md:mt-4 md:text-xl">{label}</h1>
      {/* Pre-allocated badge slot: always renders so the layout NEVER reflows
          when lock/timer mount or unmount. */}
      <div className="mx-auto mt-3 flex min-h-[56px] items-center justify-center gap-3 md:mt-4 md:min-h-[80px] md:gap-4">
        {isLocked && (
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full bg-elija-void text-elija-foreground shadow-lg md:h-20 md:w-20"
            aria-label="Locked by parent"
            role="img"
          >
            <Lock className="h-7 w-7 md:h-10 md:w-10" strokeWidth={2.5} />
          </div>
        )}
        {(item?.minDurationSeconds ?? 0) > 0 && (
          <div
            className={`relative h-14 w-14 rounded-full bg-elija-void md:h-20 md:w-20 ${isTimerUnlockedPulse ? "elija-timer-pulse" : ""}`}
            style={timerPieStyle}
            aria-label="Visual timer"
            onAnimationEnd={onTimerPulseEnd}
          />
        )}
      </div>
    </motion.div>
  );
}

function CalmStartupFallback({
  imageUrl,
  glyph = "·",
}: {
  imageUrl?: string;
  label?: string;
  glyph?: string;
}) {
  return (
    <main className="elija-kiosk-shell bg-elija-void text-elija-foreground">
      <section
        className="flex min-h-screen items-center justify-center p-10"
        aria-label="Loading"
      >
        <div className="flex aspect-square w-full max-w-[56vh] items-center justify-center rounded-[32px] border border-elija-line bg-elija-symbol">
          <div className="mx-auto flex h-48 w-48 items-center justify-center overflow-hidden rounded-[32px] bg-elija-symbol">
            <KidConceptImage
              src={imageUrl}
              fallback={<span className="text-[7rem] leading-none">{glyph}</span>}
              className="h-full w-full rounded-[32px]"
              innerRoundedClassName="rounded-[32px]"
            />
          </div>
        </div>
      </section>
    </main>
  );
}

function NightModeScene({
  type,
  onHiddenWakeTap,
}: {
  type: "amber-lava" | "sand-pendulum";
  onHiddenWakeTap: () => void;
}) {
  return (
    <section
      className="relative min-h-screen overflow-hidden bg-elija-void brightness-50"
      aria-label="Night mode"
    >
      <button
        type="button"
        onClick={onHiddenWakeTap}
        className="absolute left-0 top-0 z-20 h-24 w-24 opacity-0"
        aria-label="Wake planner"
      />
      {type === "amber-lava" ? <AmberLava /> : <SandPendulum />}
    </section>
  );
}

function AmberLava() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      {[0, 1, 2, 3, 4].map((index) => (
        <span
          key={index}
          className="elija-lava-bubble absolute bottom-[-22vh] block rounded-full blur-sm"
          style={{
            left: `${14 + index * 17}%`,
            width: `${90 + index * 18}px`,
            height: `${90 + index * 18}px`,
            animationDelay: `${index * -8}s`,
          }}
        />
      ))}
    </div>
  );
}

function SandPendulum() {
  return (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 1200 800"
      role="img"
      aria-label="Sand pendulum pattern"
    >
      <g
        className="elija-pendulum-lines"
        fill="none"
        stroke="rgba(226, 232, 240, 0.28)"
        strokeWidth="1.5"
      >
        <path d="M120 420 C 300 210, 500 610, 600 400 S 900 590, 1080 380" />
        <path d="M140 470 C 330 250, 500 560, 600 430 S 880 540, 1060 430" />
        <path d="M180 520 C 360 310, 510 520, 600 460 S 840 500, 1020 480" />
      </g>
    </svg>
  );
}
