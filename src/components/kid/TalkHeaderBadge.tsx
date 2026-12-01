/**
 * TalkHeaderBadge — the picture header of every talker drawer.
 *
 * Children read pictures, not words: the header shows WHERE the child is
 * (talker bubble, category picture, activity symbol) instead of a sentence.
 * With `onBack` it becomes one pill — big back arrow + picture — and a tap
 * anywhere on it goes one level back. Without `onBack` a tap does nothing.
 * Holding it for `ADULT_MODE_HOLD_MS` fills the blue Pro ring and starts Pro
 * mode right here, so caregivers never have to walk back to the bear.
 */
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useKioskExitGesture } from "@/hooks/useKioskExitGesture";
import { cn } from "@/lib/utils";
import { ADULT_MODE_HOLD_MS } from "@elija-os/core/kid/adultMode";
import { playControlTap } from "@/lib/audio/elijaAudio";

const noop = () => {};

export function TalkHeaderBadge({
  label,
  imageUrl,
  icon,
  onBack,
  onProEnter,
  proActive = false,
}: {
  /** Accessible name of the place (screen readers keep the words). */
  label: string;
  imageUrl?: string | null;
  icon?: ReactNode;
  onBack?: () => void;
  onProEnter?: () => void;
  proActive?: boolean;
}) {
  const { t } = useTranslation(["live"]);
  const { progress, handlers } = useKioskExitGesture(onProEnter ?? noop, {
    longPressMs: ADULT_MODE_HOLD_MS,
    onShortPress: onBack
      ? () => {
          playControlTap();
          onBack();
        }
      : noop,
    slopPx: 32,
  });
  const showRing = Boolean(onProEnter) && progress > 0.02;
  const picture = (
    <span
      className={cn(
        "relative flex shrink-0", onBack ? "h-12 w-12" : "h-14 w-14", " items-center justify-center rounded-full bg-elija-foreground text-elija-void",
        proActive && "ring-4 ring-elija-adult/70",
      )}
    >
      <span className="block h-full w-full overflow-hidden rounded-full">
        {imageUrl ? (
          <span
            aria-hidden
            className="pointer-events-none block h-full w-full bg-cover bg-center"
            style={{ backgroundImage: `url(${imageUrl})`, WebkitTouchCallout: "none" }}
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center">{icon}</span>
        )}
      </span>
      {showRing ? (
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-2 z-20 rounded-full"
          style={{
            background: `conic-gradient(var(--elija-adult) ${progress * 360}deg, transparent 0deg)`,
            WebkitMask: "radial-gradient(circle, transparent 58%, #000 61%)",
            mask: "radial-gradient(circle, transparent 58%, #000 61%)",
          }}
        />
      ) : null}
    </span>
  );
  return (
    <button
      type="button"
      data-talk-header-badge
      aria-label={onBack ? `${t("live:talk.back", { defaultValue: "Zurück" })}: ${label}` : label}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onBack?.();
      }}
      {...handlers}
      style={{ WebkitTapHighlightColor: "transparent", WebkitTouchCallout: "none" }}
      className={cn(
        "flex shrink-0 touch-none select-none items-center rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70",
        onBack ? "gap-1 bg-elija-foreground p-1 pl-2 text-elija-void active:scale-95" : "p-0",
      )}
    >
      {onBack ? <ChevronLeft className="h-9 w-9" strokeWidth={2.75} aria-hidden /> : null}
      {picture}
    </button>
  );
}
