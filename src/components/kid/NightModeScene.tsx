/**
 * Kid View night screen; also rendered as a read-only preview in Settings.
 * The bedtime card stays as the familiar anchor; every control fades away
 * except one calm moon button for the night talker.
 */
import { useEffect, useState } from "react";
import { Moon } from "lucide-react";

export function NightModeScene({
  type,
  onHiddenWakeTap,
  card,
  onTalk,
  talkLabel,
  onCardTap,
  preview,
}: {
  type: "amber-lava" | "sand-pendulum";
  onHiddenWakeTap?: () => void;
  card?: { label: string; imageUrl: string | null } | null;
  onTalk?: () => void;
  talkLabel?: string;
  /** Tap on the bedtime card: the bear whispers that it is still bedtime. */
  onCardTap?: () => void;
  /** Settings preview: no wake lock, dim right away. */
  preview?: boolean;
}) {
  // The screen stays awake as a soft night light, and slowly dims after a
  // minute; any touch brightens it again for a while.
  const [dim, setDim] = useState(false);
  const [touchTick, setTouchTick] = useState(0);
  useEffect(() => {
    setDim(false);
    const id = window.setTimeout(() => setDim(true), preview ? 2500 : 60_000);
    return () => window.clearTimeout(id);
  }, [touchTick, preview]);
  useEffect(() => {
    if (preview) return;
    let lock: { release: () => Promise<void> } | null = null;
    let alive = true;
    const request = async () => {
      try {
        const wl = (navigator as any).wakeLock;
        if (wl && document.visibilityState === "visible") lock = await wl.request("screen");
        if (!alive) void lock?.release();
      } catch {
        /* not supported: the device's own timeout applies */
      }
    };
    void request();
    const onVis = () => document.visibilityState === "visible" && void request();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release();
    };
  }, [preview]);
  return (
    <section
      className="elija-night-scene relative min-h-dvh overflow-hidden bg-elija-void"
      aria-label="Night mode"
      onPointerDown={() => setTouchTick((n) => n + 1)}
    >
      <div
        className={`pointer-events-none absolute inset-0 z-[15] bg-elija-void transition-opacity duration-[4000ms] ${
          dim ? "opacity-60" : "opacity-0"
        }`}
        aria-hidden
      />
      <div className="absolute inset-0 brightness-50">
        {type === "amber-lava" ? <AmberLava /> : <SandPendulum />}
      </div>
      <div className="elija-night-vignette pointer-events-none absolute inset-0" aria-hidden />
      <button
        type="button"
        onClick={onHiddenWakeTap}
        className="absolute left-0 top-0 z-20 h-24 w-24 opacity-0"
        aria-label="Wake planner"
      />
      {card ? (
        <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center gap-5 px-6">
          <button
            type="button"
            onClick={onCardTap}
            disabled={!onCardTap}
            aria-label={card.label}
            className="elija-night-card focus-ring block h-[min(52vw,52vh)] w-[min(52vw,52vh)] max-h-96 max-w-96 overflow-hidden rounded-[2.25rem]"
          >
            {card.imageUrl ? (
              <img
                src={card.imageUrl}
                alt=""
                className="h-full w-full object-cover opacity-80"
                draggable={false}
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-7xl" aria-hidden>
                🌙
              </span>
            )}
          </button>
          <p className="text-2xl font-semibold tracking-tight text-elija-night-ink">{card.label}</p>
        </div>
      ) : null}
      {onTalk ? (
        <button
          type="button"
          onClick={onTalk}
          aria-label={talkLabel}
          className="elija-night-moon focus-ring absolute bottom-[calc(2rem+env(safe-area-inset-bottom))] left-1/2 z-20 flex h-20 w-20 -translate-x-1/2 items-center justify-center rounded-full"
        >
          <Moon className="h-9 w-9 text-elija-night-ink" aria-hidden />
        </button>
      ) : null}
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
