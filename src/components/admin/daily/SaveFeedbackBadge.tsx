import { useEffect, useState } from "react";
import { Loader2, Check } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { BearBrandMark } from "@/components/branding/BearBrandMark";

export type SaveFeedbackState = "idle" | "saving" | "bear" | "done" | "error";

export type SaveFeedbackBadgeProps = {
  state: SaveFeedbackState;
  /** Display name of the admin who saved (shown in `done` state). */
  adminName?: string | null;
  /** Optional avatar URL for the admin. */
  adminAvatarUrl?: string | null;
  /** Auto-advance from `bear` → `done` after this many ms (default 700). */
  bearHoldMs?: number;
  /** Called when the `bear` hold completes. Use to flip the parent state to `done`. */
  onBearHoldComplete?: () => void;
  className?: string;
};

/**
 * State machine: idle → saving (spinner) → bear logo (700ms) → done (check + avatar).
 * Pure presentational; the parent owns the state transitions, but we self-advance
 * the `bear → done` step on a timer if `onBearHoldComplete` is provided.
 */
export function SaveFeedbackBadge({
  state,
  adminName,
  adminAvatarUrl,
  bearHoldMs = 700,
  onBearHoldComplete,
  className,
}: SaveFeedbackBadgeProps) {
  const [internalDone, setInternalDone] = useState(false);

  useEffect(() => {
    if (state !== "bear") {
      setInternalDone(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setInternalDone(true);
      onBearHoldComplete?.();
    }, bearHoldMs);
    return () => window.clearTimeout(timer);
  }, [state, bearHoldMs, onBearHoldComplete]);

  if (state === "idle") return null;

  if (state === "saving") {
    return (
      <span
        role="status"
        aria-label="Saving"
        className={cn(
          "inline-flex h-6 w-6 items-center justify-center rounded-full bg-muted text-muted-foreground",
          className,
        )}
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      </span>
    );
  }

  if (state === "error") {
    return (
      <span
        role="status"
        aria-label="Save failed"
        className={cn(
          "inline-flex h-6 items-center rounded-full bg-destructive/10 px-2 text-sm font-semibold text-destructive",
          className,
        )}
      >
        Retry
      </span>
    );
  }

  if (state === "bear" && !internalDone) {
    return (
      <span
        role="status"
        aria-label="Bear acknowledged"
        className={cn(
          "inline-flex h-6 w-6 animate-scale-in items-center justify-center rounded-full bg-primary/10 text-base leading-none",
          className,
        )}
      >
        <BearBrandMark size={24} shape="circle" />
      </span>
    );
  }

  // done
  const initial = (adminName ?? "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      role="status"
      aria-label={`Saved by ${adminName ?? "admin"}`}
      className={cn(
        "inline-flex h-6 animate-fade-in items-center gap-1.5 rounded-full bg-primary/10 pl-1.5 pr-2 text-sm font-medium text-primary",
        className,
      )}
    >
      <Check className="h-3 w-3" strokeWidth={3} />
      <Avatar className="h-4 w-4">
        {adminAvatarUrl ? <AvatarImage src={adminAvatarUrl} alt={adminName ?? ""} /> : null}
        <AvatarFallback className="text-sm">{initial}</AvatarFallback>
      </Avatar>
    </span>
  );
}
