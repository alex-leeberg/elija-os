/**
 * ActiveTimerCell — small SVG ring + MM:SS countdown, ticked locally so the
 * admin Live view mirrors the iPad's running timer without per-second DB
 * round-trips. The `startedAt` timestamp comes from Supabase Presence
 * (broadcast by the iPad), so a brief network blip does NOT pause the ring —
 * we keep ticking against wall-clock time.
 */
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

export function ActiveTimerCell({
  startedAt,
  durationSeconds,
  size = 36,
}: {
  startedAt: string;
  durationSeconds: number;
  size?: number;
}) {
  const startedMs = new Date(startedAt).getTime();
  const totalMs = Math.max(0, durationSeconds) * 1000;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let raf = 0;
    let cancelled = false;
    let lastUpdate = 0;
    const tick = () => {
      if (cancelled) return;
      const t = Date.now();
      // Throttle to ~4 fps; the eye can't tell faster on a 36px ring and
      // it lets iOS keep this cheap when the tab is foregrounded.
      if (t - lastUpdate >= 250) {
        lastUpdate = t;
        setNow(t);
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, []);

  const elapsed = Math.max(0, now - startedMs);
  const remainingMs = totalMs > 0 ? Math.max(0, totalMs - elapsed) : 0;
  const progress = totalMs > 0 ? Math.min(1, elapsed / totalMs) : 1;
  const ready = totalMs === 0 ? true : progress >= 1;

  const radius = size / 2 - 3;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const mm = Math.floor(remainingMs / 60_000);
  const ss = Math.floor((remainingMs % 60_000) / 1000);
  const label = totalMs === 0 ? "—" : `${mm}:${String(ss).padStart(2, "0")}`;

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="currentColor"
            strokeOpacity={0.15}
            strokeWidth={3}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="currentColor"
            className={cn(ready ? "text-emerald-500" : "text-primary")}
            strokeWidth={3}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 250ms linear" }}
          />
        </svg>
      </div>
      <span
        className={cn(
          "min-w-[42px] font-mono text-xs font-semibold tabular-nums",
          ready ? "text-emerald-500" : "text-foreground",
        )}
        aria-live="polite"
      >
        {ready ? "Ready" : label}
      </span>
    </div>
  );
}
