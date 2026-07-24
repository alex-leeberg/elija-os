/**
 * KidOverlayExitButton — visible kiosk-exit control rendered on top of the
 * embedded Kid View overlay inside `/admin/live`.
 *
 * Replaces the invisible KioskExitTarget for the parent (admin) flow:
 * the PO MUST be able to see how to leave. The button is subtle (ghost +
 * blurred backdrop) but unmistakable. It keeps the same 8-tap / 8-second
 * security via `useKioskExitGesture`, with an amber progress ring during
 * long-press for explicit feedback.
 */
import { Repeat } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useKioskExitGesture } from "@/hooks/useKioskExitGesture";

export function KidOverlayExitButton({ onExit }: { onExit: () => void }) {
  const { t } = useTranslation("live");
  const { progress, handlers } = useKioskExitGesture(onExit);

  const showRing = progress > 0.02;
  const ringStyle = {
    background: `conic-gradient(rgba(245,158,11,0.85) ${progress * 360}deg, transparent 0deg)`,
  };

  return (
    <div
      role="button"
      aria-label={t("kiosk.exitToAdmin")}
      tabIndex={0}
      className="absolute right-3 top-3 z-50 flex h-11 w-11 touch-none select-none items-center justify-center rounded-full border border-elija-line/60 bg-elija-panel/40 text-elija-foreground/80 shadow-elija-soft backdrop-blur transition-colors hover:bg-elija-panel/70"
      style={{ WebkitTapHighlightColor: "transparent" }}
      {...handlers}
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
      <Repeat className="relative z-10 h-4 w-4" />
    </div>
  );
}
