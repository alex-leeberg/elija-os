/**
 * KidOverlayExitButton — the "Mama und Papa" control in the child's rail.
 *
 * One place, two meanings:
 *   - a SHORT tap belongs to the child (`onChildTap`): the bear says the one
 *     fixed sentence "Ich möchte zu Mama oder Papa." and the parents get a
 *     quiet nudge,
 *   - a LONG hold belongs to the parent: it leaves the kid view, with the same
 *     amber progress ring and the same hold time as before.
 *
 * On a device configured for instant switching (hold time 0) and in the public
 * demo the short tap stays the switch — no child action is triggered there.
 */
import { useEffect, useState } from "react";
import { isExperienceEmbed } from "@/lib/demo/experienceEmbed";

import { useTranslation } from "react-i18next";

import {
  deviceClassForWidth,
  effectiveHoldMs,
} from "@elija-os/core/kid/kioskExitLock";
import { DEFAULT_PARENT_BUTTON_ICON } from "@elija-os/core/talk/parentButton";
import { LucideDynamicIcon } from "@/components/admin/LucideDynamicIcon";
import { KidRailSpeakingIndicator, KID_RAIL_BUTTON } from "@/components/kid/KidTalkButton";
import { Button } from "@/components/ui/button";
import { useKioskExitGesture } from "@/hooks/useKioskExitGesture";
import { useDemoHighlight, useIsHighlighted } from "@/lib/demo/demoHighlightStore";
import { useDemoHint } from "@/lib/demo/demoHints";
import { useDemoMode } from "@/lib/demo/demoMode";
import { useLiveState } from "@/lib/live/liveStateContext";
import { cn } from "@/lib/utils";

export function KidOverlayExitButton({
  onExit,
  onChildTap,
  icon,
  childLabel,
  speaking = false,
  className,
}: {
  onExit: () => void;
  /** The child's short-tap action. Ignored where a tap already switches views. */
  onChildTap?: () => void;
  /** Lucide icon name chosen by the family for the child's own button. */
  icon?: string | null;
  /** Spoken sentence, used as the accessible name of the child's action. */
  childLabel?: string | null;
  speaking?: boolean;
  className?: string;
}) {
  const { t } = useTranslation(["live", "demo"]);

  const { liveKidViewSettings } = useLiveState();
  const [deviceClass, setDeviceClass] = useState(() =>
    deviceClassForWidth(typeof window === "undefined" ? 0 : window.innerWidth),
  );
  useEffect(() => {
    const onResize = () => setDeviceClass(deviceClassForWidth(window.innerWidth));
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const holdMs = effectiveHoldMs(liveKidViewSettings?.exitHold ?? null, deviceClass);
  const { progress, handlers } = useKioskExitGesture(onExit, {
    longPressMs: holdMs,
    ...(onChildTap && holdMs !== 0 ? { onShortPress: onChildTap } : {}),
  });

  // Public demo: the 8-tap / 8-second kiosk lock is a hurdle for a visitor who
  // is only here to look around, so the control switches instantly. Paying
  // tenants keep the full gesture untouched.
  const isDemo = useDemoMode();
  // One voice at a time: while the Founder's Hub still has the floor (never
  // closed in this visit) the child view says nothing at all.
  const { hubEverClosed } = useDemoHighlight();
  const mayNudge = isDemo && hubEverClosed;
  const hint = useDemoHint("exit-kid", mayNudge, { autoHideMs: 5200 });
  const demoHandlers = {
    onClick: () => {
      hint.dismiss();
      onExit();
    },
  };


  // In the public demo this beacon is ALWAYS on once the hub has been closed:
  // expert feedback showed that a visitor who never opens the Founder's Hub
  // never finds the way back to the parent view. For paying tenants it still
  // only lights up when the hub armed it (which never happens outside the demo).
  const beacon = useIsHighlighted("exit-kid", isDemo) || mayNudge;

  // `/erleben`: the parent phone is right next to the tablet — no way-out button needed.
  const [experienceEmbed] = useState(isExperienceEmbed);
  const showRing = !isDemo && progress > 0.02;
  const ringStyle = {
    background: `conic-gradient(rgba(245,158,11,0.85) ${progress * 360}deg, transparent 0deg)`,
  };

  if (experienceEmbed) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={
        onChildTap
          ? (childLabel?.trim() ||
            t("live:talk.parentButton", { defaultValue: "Mama und Papa" }))
          : t("live:kiosk.exitToAdmin")
      }
      aria-busy={speaking || undefined}

      className={cn(
        KID_RAIL_BUTTON,
        "z-10 touch-none select-none",
        // Beacon: solid amber, thick ring and a breathing outer glow — the way
        // back out of the child face must never be a guessing game.
        beacon &&
          "elija-beacon border-amber-300 bg-amber-400 text-amber-950 ring-4 ring-amber-300/70 ring-offset-2 ring-offset-black/20 hover:bg-amber-300",
        speaking && !showRing && !beacon && "border-elija-safe ring-4 ring-elija-safe/80",
        className,
      )}
      style={{ WebkitTapHighlightColor: "transparent" }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (isDemo || holdMs === 0 || !onChildTap) onExit();
        else onChildTap();
      }}
      {...(isDemo ? demoHandlers : handlers)}
    >

      {showRing && (
        <div
          className="pointer-events-none absolute inset-0 rounded-full"
          style={ringStyle}
          aria-hidden="true"
        >
          <div className="absolute inset-[3px] rounded-full bg-elija-panel/80 backdrop-blur" />
        </div>
      )}
      <LucideDynamicIcon
        name={icon || DEFAULT_PARENT_BUTTON_ICON}
        className={cn("relative z-10 h-5 w-5", beacon && "h-6 w-6")}
      />
      <KidRailSpeakingIndicator active={speaking && !showRing && !beacon} />
      {/* A glow says "look here", a word says what happens here. Demo only,
          once per visit, and it disappears as soon as the control is used. */}
      {hint.visible ? (
        <span className="pointer-events-none absolute left-full top-1/2 z-10 ml-2 -translate-y-1/2 animate-pulse whitespace-nowrap rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-sm font-semibold text-amber-900 shadow-elija-soft motion-reduce:animate-none">
          {t("demo:switchHint.toParent")}
        </span>
      ) : null}
    </Button>
  );

}
