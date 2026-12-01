/**
 * The two top controls of the child's rail.
 *
 * `KidBearButton` is the bear logo: the child learned it first, so tapping it
 * opens the speaking board just like the speak button. Reading the current
 * activity out loud stays on the activity card tap.
 *
 * `KidTalkButton` is the door into the speaking board. It shares its whole look
 * with the "Mum and dad" control (see KID_RAIL_BUTTON) so the child sees two
 * equally strong buttons under the bear instead of one hidden one.
 */
import { MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useKioskExitGesture } from "@/hooks/useKioskExitGesture";

/**
 * Shared look of the two real buttons in the rail: a calm but clearly raised
 * disc, 44px, same focus ring. Kept in one place so the speak button and the
 * parent button can never drift apart again.
 */
export const KID_RAIL_BUTTON =
  "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-elija-foreground/25 bg-elija-foreground/15 p-0 text-elija-foreground shadow-elija-soft backdrop-blur transition-colors hover:bg-elija-foreground/25 focus-visible:ring-4 focus-visible:ring-elija-safe/70";

export type KidTalkButtonProps = {
  label: string;
  onClick: () => void;
  /** Positioning is owned by the host — the button lives in the control rail. */
  className?: string;
  speaking?: boolean;
};

export function KidRailSpeakingIndicator({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <>
      <span
        aria-hidden
        className="pointer-events-none absolute -inset-1 rounded-full bg-elija-safe/25 blur-sm motion-safe:animate-pulse"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-0.5 -right-0.5 z-20 flex h-4 items-end gap-0.5 rounded-full bg-elija-void/90 px-1 py-0.5 ring-1 ring-elija-safe"
      >
        {[2, 3, 2].map((height, index) => (
          <span
            key={`${height}-${index}`}
            className="w-0.5 rounded-full bg-elija-safe motion-safe:animate-pulse"
            style={{ height: `${height * 2}px`, animationDelay: `${index * 110}ms` }}
          />
        ))}
      </span>
    </>
  );
}

/**
 * The bear. A short tap opens the speaking board (the child's action). When
 * `onLongPress` is given, holding the bear for `longPressMs` belongs to the
 * adult: a blue ring fills, and the board is NOT opened.
 */
export function KidBearButton({
  label,
  onClick,
  className,
  speaking = false,
  onLongPress,
  longPressMs = 2000,
  adultActive = false,
  holdTone = "adult",
}: KidTalkButtonProps & {
  onLongPress?: () => void;
  longPressMs?: number;
  adultActive?: boolean;
  /** "offline": grey hold ring — Pro is not available without network. */
  holdTone?: "adult" | "offline";
}) {
  return (
    <div className={cn("kid-talk-button-shell", className)}>
      {onLongPress ? (
        <KidBearHoldButton
          label={label}
          onClick={onClick}
          onLongPress={onLongPress}
          longPressMs={longPressMs}
          speaking={speaking}
          adultActive={adultActive}
          holdTone={holdTone}
        />
      ) : (
        <Button
          type="button"
          variant="ghost"
          onClick={onClick}
          aria-label={label}
          aria-busy={speaking || undefined}
          className={cn(BEAR_CLASS, speaking ? "border-elija-safe ring-4 ring-elija-safe/80" : "border-elija-line")}
        >
          <BearFace />
          <KidRailSpeakingIndicator active={speaking} />
        </Button>
      )}
    </div>
  );
}

const BEAR_CLASS =
  "kid-talk-button relative h-11 w-11 shrink-0 overflow-visible rounded-full border bg-elija-panel p-0 shadow-elija-soft transition-all hover:bg-elija-panel focus-visible:ring-4 focus-visible:ring-elija-safe/70 active:scale-90 motion-reduce:transition-none";

function BearFace() {
  return (
    <span className="relative z-10 block h-full w-full select-none overflow-hidden rounded-full" style={{ WebkitTouchCallout: "none" }}>
      {/* Background, not <img>: iOS Safari hijacks a long press on images
          (preview + "Save to Photos"), which killed the adult-mode hold. */}
      <span
        aria-hidden
        className="pointer-events-none block h-full w-full select-none bg-cover bg-center"
        style={{
          backgroundImage: "url(/elija-logo.png)",
          WebkitTouchCallout: "none",
          WebkitUserSelect: "none",
        }}
      />
    </span>
  );
}

function KidBearHoldButton({
  label,
  onClick,
  onLongPress,
  longPressMs,
  speaking,
  adultActive,
  holdTone,
}: {
  label: string;
  onClick: () => void;
  onLongPress: () => void;
  longPressMs: number;
  speaking: boolean;
  adultActive: boolean;
  holdTone: "adult" | "offline";
}) {
  const { progress, handlers } = useKioskExitGesture(onLongPress, {
    longPressMs,
    onShortPress: onClick,
    slopPx: 32,
  });
  const showRing = progress > 0.02;
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={label}
      aria-busy={speaking || undefined}
      className={cn(
        BEAR_CLASS,
        "touch-none select-none",
        adultActive
          ? "border-elija-adult ring-4 ring-elija-adult/70"
          : speaking && !showRing
            ? "border-elija-safe ring-4 ring-elija-safe/80"
            : "border-elija-line",
      )}
      style={{ WebkitTapHighlightColor: "transparent", WebkitTouchCallout: "none" }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onClick();
      }}
      onContextMenu={(event) => event.preventDefault()}
      {...handlers}
    >
      {showRing ? (
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-2.5 z-20 rounded-full"
          style={{
            background: `conic-gradient(var(${holdTone === "offline" ? "--elija-line" : "--elija-adult"}) ${progress * 360}deg, transparent 0deg)`,
            WebkitMask: "radial-gradient(circle, transparent 52%, #000 55%)",
            mask: "radial-gradient(circle, transparent 52%, #000 55%)",
          }}
        />
      ) : null}
      <BearFace />
      <KidRailSpeakingIndicator active={speaking && !showRing} />
    </Button>
  );
}

/** A stable, activity-independent doorway into the child's speaking surface. */
export function KidTalkButton({ label, onClick, className }: KidTalkButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onClick}
      aria-label={label}
      className={cn(KID_RAIL_BUTTON, "active:scale-90 motion-reduce:transition-none", className)}
    >
      <MessageCircle className="h-5 w-5" strokeWidth={1.75} fill="currentColor" aria-hidden />
    </Button>
  );
}
