/**
 * TalkSpeakingWave — "this is being said right now".
 *
 * A calm row of bars that swings while a sentence plays and disappears the
 * moment it ends. It is deliberately not a reward animation: no colour change,
 * no bouncing, no sound of its own — only the honest signal that the voice is
 * busy, so the child understands that waiting is short and expected.
 *
 * Motion respects `prefers-reduced-motion`: the bars then stand still and the
 * green frame around the tapped tile carries the message alone.
 */
import { cn } from "@/lib/utils";

const BARS = [0, 1, 2, 3, 4, 5, 6];

export function TalkSpeakingWave({
  active,
  label,
  className,
}: {
  active: boolean;
  /** Announced to a screen reader while the sentence plays. */
  label: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-6 items-center justify-center gap-1 transition-opacity duration-200",
        active ? "opacity-100" : "opacity-0",
        className,
      )}
      aria-live="polite"
      role="status"
    >
      {BARS.map((bar) => (
        <span
          key={bar}
          aria-hidden
          className={cn(
            "w-1.5 rounded-full bg-elija-safe",
            active ? "motion-safe:animate-pulse" : null,
          )}
          style={{
            height: active ? `${8 + ((bar * 7) % 16)}px` : "6px",
            animationDelay: `${bar * 90}ms`,
            animationDuration: "800ms",
          }}
        />
      ))}
      <span className="sr-only">{active ? label : ""}</span>
    </div>
  );
}
