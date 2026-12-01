/**
 * The bear as a visible speaker in Kid View. Every bear line (planner taps,
 * announcements, promise lines) publishes to `bearSpotlightBus`:
 *  - while a line plays, everything dims except the card it talks about;
 *  - between two lines the dim fades out and back in on the next card;
 *  - his round portrait + green speaking wave fade in with the first line and
 *    stay while further lines follow, fading out only after the last one.
 * Presentation only — pointer-events off, nothing changes the day.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import personaAsset from "@/assets/branding/bear_persona_kid.jpeg.asset.json";
import videoAsset from "@/assets/branding/bear_persona_talking.mp4.asset.json";
import { TalkSpeakingWave } from "@/components/kid/TalkSpeakingWave";
import type { BearPresenceMode } from "@elija-os/core/kid/bearPresence";
import { showBearSpotlight } from "@elija-os/core/kid/bearPresence";
import { useBearSpotlightLine } from "@/lib/voice/bearSpotlightBus";
import { cn } from "@/lib/utils";
import { cachedPictureUrl } from "@/lib/offline/pictureCache";

/** Portrait + talking clip as device copies, so the bear shows without network. */
function useDeviceCopy(key: string, remote: string): string {
  const [url, setUrl] = useState(remote);
  useEffect(() => {
    let live = true;
    void cachedPictureUrl(key, remote).then((u) => { if (live && u) setUrl(u); });
    return () => { live = false; };
  }, [key, remote]);
  return url;
}

/** Gap between two bear lines that keeps the portrait on screen. */
const AVATAR_LINGER_MS = 1200;
/** First frame of the talking clip where the mouth already moves. */
const VIDEO_TALK_START_S = 0.6;
type Rect = { top: number; left: number; width: number; height: number };

function findTarget(selector: string | null): HTMLElement | null {
  if (!selector) return null;
  const all = document.querySelectorAll<HTMLElement>(selector);
  // The topmost (last mounted, e.g. inside an open overlay) visible match wins.
  for (let i = all.length - 1; i >= 0; i -= 1) {
    const el = all[i];
    if (el && el.getBoundingClientRect().width > 0) return el;
  }
  return null;
}

export function BearSpotlight({ mode, adultMode }: { mode: BearPresenceMode; adultMode: boolean }) {
  const line = useBearSpotlightLine();
  const speaking = showBearSpotlight(mode, line?.text ?? null, { adultMode });
  const [avatarOn, setAvatarOn] = useState(false);
  const [hole, setHole] = useState<Rect | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const portraitUrl = useDeviceCopy("bear:persona-kid", personaAsset.url);
  const videoUrl = useDeviceCopy("bear:talking", videoAsset.url);
  /** The video covers the picture only while it really plays — never an empty disc. */
  const [videoPlaying, setVideoPlaying] = useState(false);

  useEffect(() => {
    if (speaking) { setAvatarOn(true); return; }
    const t = window.setTimeout(() => setAvatarOn(false), AVATAR_LINGER_MS);
    return () => window.clearTimeout(t);
  }, [speaking]);

  // Lips move only while sound plays: the clip's mouth starts at ~0.6 s, so
  // each line jumps there and plays; between lines the face rests (paused).
  useEffect(() => {
    const v = videoRef.current;
    if (!v || mode !== "animated") return;
    v.muted = true;
    if (speaking) {
      try { v.currentTime = VIDEO_TALK_START_S; } catch { /* not seekable yet */ }
      void v.play().catch(() => { /* poster stays */ });
    } else {
      setVideoPlaying(false);
      v.pause();
      try { v.currentTime = 0; } catch { /* ignore */ }
    }
  }, [speaking, line?.id, mode]);

  useEffect(() => {
    if (!speaking) return;
    const selector = line?.target ?? null;
    const measure = () => {
      const r = findTarget(selector)?.getBoundingClientRect();
      setHole(r && r.width > 0 ? { top: r.top - 10, left: r.left - 10, width: r.width + 20, height: r.height + 20 } : null);
    };
    measure();
    const el = findTarget(selector);
    const ro = typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(measure) : null;
    if (ro && el) ro.observe(el);
    const raf = window.setInterval(measure, 250); // cards animate in/out
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      ro?.disconnect();
      window.clearInterval(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [speaking, line?.id, line?.target]);

  if (mode === "off" || adultMode || typeof document === "undefined") return null;
  return createPortal(
    <div aria-hidden data-bear-spotlight={speaking ? "" : undefined} className="pointer-events-none fixed inset-0 z-[240] overflow-hidden">
      {/* Dim: fades per line so the pause between lines reveals everything again. */}
      <div className={cn("absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none", speaking ? "opacity-100" : "opacity-0")}>
        {hole ? (
          <span
            data-bear-spotlight-hole=""
            className="bear-spotlight-hole absolute rounded-[2rem]"
            style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height }}
          />
        ) : (
          <span className="absolute inset-0 bg-elija-void/75" />
        )}
      </div>
      {/* Portrait: stays across consecutive lines. */}
      <div
        data-bear-avatar={avatarOn ? "" : undefined}
        className={cn(
          "absolute inset-x-0 bottom-0 flex justify-center px-4 pb-[max(2rem,env(safe-area-inset-bottom))] transition-opacity duration-500 motion-reduce:transition-none",
          avatarOn ? "opacity-100" : "opacity-0",
        )}
      >
        <div className="flex items-center gap-4 rounded-full bg-elija-void/70 py-2 pl-2 pr-6 shadow-elija-soft" role="status">
          <span className="relative h-28 w-28 shrink-0 overflow-hidden rounded-full border-4 border-elija-timer bg-elija-foreground sm:h-36 sm:w-36">
            <img src={portraitUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
            {mode === "animated" ? (
              <video
                ref={videoRef}
                src={videoUrl}
                poster={portraitUrl}
                loop
                muted
                playsInline
                preload="auto"
                disablePictureInPicture
                onPlaying={() => setVideoPlaying(true)}
                onError={() => setVideoPlaying(false)}
                onStalled={() => setVideoPlaying(false)}
                className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-200 motion-reduce:hidden", videoPlaying ? "opacity-100" : "opacity-0")}
              />
            ) : null}
          </span>
          <TalkSpeakingWave active={speaking} label="" className="h-10 w-16" />
        </div>
      </div>
    </div>,
    document.body,
  );
}
