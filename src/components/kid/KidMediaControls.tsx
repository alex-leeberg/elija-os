/**
 * KidMediaControls — the ONE media bar every child already knows.
 *
 * Children do not know cassette recorders: they know the single round button in
 * the middle of a video that switches between the two pause bars and the play
 * triangle. So this pill shows exactly one state at a time:
 *
 *   [ steps? ]   ( PAUSE / PLAY )   [ skip | timer | lock ]
 *
 * The right slot is deliberately exclusive. A timer that runs out next to a
 * parent lock would promise something the child cannot have, so only one of
 * skip, timer or lock is ever visible — always in the same place, same size.
 *
 * The same pill is rendered under the active card AND at the top of the pause
 * drawer, so the child sees one control surface, never two dialects.
 */
import { Check, ChevronDown, Lock, Moon, Pause, Play, Waves } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import type { CompletionSlotPhase } from "@elija-os/core/kid/completionSlot";

import { GlassPanel } from "@/components/ui/glass-panel";
import { pulseElijaHaptics } from "@/lib/audio/elijaAudio";
import { cn } from "@/lib/utils";

/** Which single action the right slot carries right now. */
export type KidMediaRightSlot = "skip" | "timer" | "locked";

export type KidMediaControlsProps = {
  /** True while the plan is paused: the centre button offers play. */
  paused: boolean;
  onToggle: () => void;
  pauseLabel: string;
  playLabel: string;
  right: KidMediaRightSlot;
  skipLabel: string;
  skipDisabled?: boolean;
  /** Bedtime card: the check becomes a moon that starts the night. */
  skipMoon?: boolean;
  onSkip: () => void;
  timerLabel: string;
  timerPieStyle?: CSSProperties;
  timerPulse?: boolean;
  onTimerPulseEnd?: () => void;
  lockedLabel: string;
  /** Tapping the lock calls the parents — the family's own spoken sentence. */
  onLockedTap?: () => void;
  /** Holding lock or timer for 4 s lifts it — visual feedback only, no sound or buzz. */
  onHoldUnlock?: (kind: "timer" | "lock") => void;
  /** Holding the green check for 4 s locks the active card from Kid View. */
  onHoldLock?: () => void;
  stepsLabel: string;
  /** Only rendered when this activity really has steps. */
  hasSteps?: boolean;
  onSteps?: () => void;
  flowLabel: string;
  onFlow: () => void;
  /** The main card uses one fused completion dock; the drawer stays controls-only. */
  dock?: boolean;
  slotPhase?: CompletionSlotPhase;
  slotRef?: Ref<HTMLDivElement>;
  className?: string;
};

const SIDE_BUTTON =
  "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-elija-line bg-elija-panel/70 text-elija-foreground transition-transform hover:bg-elija-panel focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70 active:scale-90 disabled:opacity-35 motion-reduce:transition-none";

export function KidMediaControls({
  paused,
  onToggle,
  pauseLabel,
  playLabel,
  right,
  skipLabel,
  skipDisabled = false,
  skipMoon = false,
  onSkip,
  timerLabel,
  timerPieStyle,
  timerPulse = false,
  onTimerPulseEnd,
  lockedLabel,
  onLockedTap,
  onHoldUnlock,
  onHoldLock,
  flowLabel,
  onFlow,
  dock = false,
  slotPhase = "closed",
  slotRef,
  className,
}: KidMediaControlsProps) {
  const slotOpen = slotPhase === "open" || slotPhase === "inserted";

  return (
    <div
      ref={dock ? slotRef : undefined}
      data-kid-drop-zone={dock || undefined}
      data-kid-slot-phase={dock ? slotPhase : undefined}
      className={cn(
        "relative z-20 mt-3 w-full max-w-[460px] md:max-w-[min(460px,44vh)]",
        dock && "mt-8",
        dock && slotOpen && "drop-shadow-lg",
        className,
      )}
    >
      {dock ? (
        /* A real slot hides the object behind it. This opaque continuation
           starts exactly at the mouth and fills the lane below, including the
           space outside the dock's rounded lower corners. */
        <div className="pointer-events-none absolute left-1/2 top-0 z-10 h-[100dvh] w-[100vw] -translate-x-1/2 bg-elija-void" />
      ) : null}
      <GlassPanel
        tone="ink"
        data-kid-media-controls
        className={cn(
          "relative z-20 flex w-full items-center justify-center gap-4 border border-elija-line bg-elija-panel px-4 py-2",
          dock
            ? "overflow-visible rounded-t-none rounded-b-[48px] border-t-0 pt-5 shadow-elija-soft"
            : "rounded-full",
        )}
      >
        {dock ? (
          <>
          {/* The card enters through this real top edge. The dock remains one
              object: slot above, familiar media controls directly below. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-5 overflow-hidden">
            <div className="absolute inset-x-0 top-1 bottom-0 bg-elija-void" />
            <div className="absolute inset-x-0 top-1 bottom-0 bg-gradient-to-b from-elija-panel/60 via-elija-panel/15 to-transparent" />
          </div>
          <div
            className={cn(
              "pointer-events-none absolute inset-x-2 top-0 z-30 h-1 rounded-full bg-elija-void shadow-inner transition-all duration-200 ease-out motion-reduce:transition-none",
              slotOpen ? "h-3 bg-elija-void ring-2 ring-elija-safe/25" : "",
            )}
          />
          <div
            className={cn(
              "pointer-events-none absolute inset-x-0 top-1 z-40 h-px origin-top bg-elija-foreground/30 shadow-lg transition-transform duration-200 ease-out motion-reduce:transition-none",
              slotOpen ? "translate-y-2" : "rotate-0",
            )}
          />
          {/* End shadows make the straight mouth read as a physical slot rather
              than a divider line, without adding another visible control. */}
          <div className="pointer-events-none absolute -left-1 top-0 z-20 h-8 w-8 rounded-full bg-elija-void/55 blur-md" />
          <div className="pointer-events-none absolute -right-1 top-0 z-20 h-8 w-8 rounded-full bg-elija-void/55 blur-md" />
          <div className="pointer-events-none absolute inset-x-0 -top-8 z-40 flex h-8 items-end justify-center pb-0.5">
            <ChevronDown
              className={cn(
                "h-7 w-7 text-elija-foreground/70 transition-all duration-200 motion-reduce:transition-none",
                slotOpen ? "translate-y-1 text-elija-safe opacity-100" : "opacity-55",
              )}
              strokeWidth={2.5}
              aria-hidden="true"
            />
          </div>
          </>
        ) : null}

      {/* Flow is always in the same place. Micro-steps remain available from
          the pause surface, so regulation never disappears between cards. */}
      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
        <button type="button" onClick={onFlow} aria-label={flowLabel} className={cn(SIDE_BUTTON, "bg-elija-safe/15 text-elija-safe")}>
          <Waves className="h-7 w-7" strokeWidth={2.25} />
        </button>
      </div>

      {/* The biggest button on the screen, always in the middle. */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={paused ? playLabel : pauseLabel}
        aria-pressed={paused}
        className={cn(
          "flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-elija-foreground/25 bg-elija-foreground/15 shadow-elija-soft backdrop-blur transition-transform duration-150 ease-out hover:bg-elija-foreground/25 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70 active:scale-90 motion-reduce:transition-none",
          paused ? "text-elija-safe ring-4 ring-elija-safe/50" : "text-elija-foreground",
        )}
      >
        {paused ? (
          <Play
            className="h-10 w-10 motion-safe:animate-in motion-safe:zoom-in-75"
            fill="currentColor"
          />
        ) : (
          <Pause className="h-10 w-10" fill="currentColor" />
        )}
      </button>

      {/* Right slot — exactly one of lock, timer, skip. */}
      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
        {right === "locked" ? (
          <HoldToUnlock onUnlock={() => onHoldUnlock?.("lock")} onTap={onLockedTap}>
            <div aria-label={lockedLabel} role="button" className={SIDE_BUTTON}>
              <Lock className="h-6 w-6" strokeWidth={2.5} />
            </div>
          </HoldToUnlock>
        ) : right === "timer" ? (
          <HoldToUnlock onUnlock={() => onHoldUnlock?.("timer")}>
          <div
            className={cn(
              "h-14 w-14 rounded-full bg-elija-void",
              timerPulse && "elija-timer-pulse",
            )}
            style={timerPieStyle}
            role="img"
            aria-label={timerLabel}
            onAnimationEnd={onTimerPulseEnd}
          />
          </HoldToUnlock>
        ) : !skipMoon && !skipDisabled && onHoldLock ? (
          <HoldToUnlock intent="lock" onUnlock={onHoldLock} onTap={onSkip}>
            <div aria-label={skipLabel} role="button" className={cn(SIDE_BUTTON, "bg-elija-safe/20 text-elija-safe")}>
              <Check className="h-7 w-7" strokeWidth={3} />
            </div>
          </HoldToUnlock>
        ) : (
          <button
            type="button"
            onClick={onSkip}
            disabled={skipDisabled}
            aria-label={skipLabel}
            className={cn(SIDE_BUTTON, skipMoon ? "bg-elija-foreground/15 text-elija-foreground" : "bg-elija-safe/20 text-elija-safe")}
          >
            {skipMoon ? <Moon className="h-7 w-7" strokeWidth={2.5} /> : <Check className="h-7 w-7" strokeWidth={3} />}
          </button>
        )}
      </div>
      </GlassPanel>
    </div>
  );
}

export const HOLD_UNLOCK_MS = 4000;
const RING_R = 30;
const RING_C = 2 * Math.PI * RING_R;

/** Hold 4 s → a ring fills; unlocking stays silent, locking confirms with haptics. */
function HoldToUnlock({ children, onUnlock, onTap, intent = "unlock" }: { children: ReactNode; onUnlock: () => void; onTap?: () => void; intent?: "lock" | "unlock" }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const clear = () => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  useEffect(() => clear, []);
  return (
    <div
      className="relative flex h-14 w-14 touch-none select-none items-center justify-center"
      style={{ WebkitTouchCallout: "none" }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={() => {
        fired.current = false;
        setHolding(true);
        timer.current = window.setTimeout(() => {
          fired.current = true;
          timer.current = null;
          setHolding(false);
          onUnlock();
          if (intent === "lock") pulseElijaHaptics(40);
        }, HOLD_UNLOCK_MS);
      }}
      onPointerUp={() => {
        const wasHolding = timer.current != null;
        clear();
        if (wasHolding && !fired.current) onTap?.();
      }}
      onPointerLeave={clear}
      onPointerCancel={clear}
    >
      {children}
      <svg className="pointer-events-none absolute -inset-1 h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r={RING_R}
          fill="none"
          className={intent === "lock" ? "stroke-(--agent-trace-amber)" : "stroke-elija-safe"}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={RING_C}
          style={{
            strokeDashoffset: holding ? 0 : RING_C,
            opacity: holding ? 1 : 0,
            transition: holding ? `stroke-dashoffset ${HOLD_UNLOCK_MS}ms linear, opacity 150ms` : "stroke-dashoffset 200ms, opacity 200ms",
          }}
        />
      </svg>
    </div>
  );
}
