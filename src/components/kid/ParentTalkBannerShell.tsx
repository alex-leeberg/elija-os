/**
 * ParentTalkBannerShell — the ONE banner look for parent→kid messages, used on
 * the Kid View (tap to hear) and in the parent view (what was announced).
 * Grows downward on small phones; text wraps instead of overflowing.
 */
import type { ReactNode } from "react";
import { Mic, X } from "lucide-react";

import { BearPersonaAvatar } from "@/components/branding/BearPersonaAvatar";
import { Button } from "@/components/ui/button";

export function ParentTalkBannerShell({
  fromBear,
  avatarUrl,
  title,
  children,
  onPress,
  onDismiss,
  dismissLabel,
  leadingVisual,
}: {
  fromBear: boolean;
  avatarUrl: string | null;
  /** Omitted for the wordless "speaking now" variant. */
  title?: string;
  children?: ReactNode;
  onPress?: () => void;
  onDismiss?: () => void;
  dismissLabel?: string;
  /** Reuse the banner look for finished artwork without impersonating a speaker. */
  leadingVisual?: ReactNode;
}) {
  const body = (
    <>
      {leadingVisual ?? <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-elija-void/10 sm:h-14 sm:w-14">
        {fromBear ? (
          <BearPersonaAvatar size={56} shape="circle" className="h-full w-full" />
        ) : avatarUrl ? (
          <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Mic className="h-7 w-7" aria-hidden />
        )}
      </span>}
      <span className="min-w-0 flex-1 break-words">
        {title ? <span className="block text-base font-bold leading-tight text-elija-void sm:text-lg">{title}</span> : null}
        {children && title ? <span className="mt-1 block text-base leading-snug text-elija-void/80">{children}</span> : null}
        {children && !title ? children : null}
      </span>
    </>
  );
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(1rem+env(safe-area-inset-top))] z-[70] flex justify-center px-3 sm:px-4">
      <div className="pointer-events-auto flex w-full max-w-xl items-start gap-2 rounded-3xl border border-elija-line bg-elija-foreground p-3 text-elija-void shadow-2xl sm:gap-3">
        {onPress ? (
          <Button
            variant="ghost"
            type="button"
            onClick={onPress}
            className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70"
          >
            {body}
          </Button>
        ) : (
          <div className="flex min-h-14 min-w-0 flex-1 items-center gap-3" role="status">
            {body}
          </div>
        )}
        {onDismiss ? <Button
          variant="ghost"
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-elija-void/70 hover:bg-elija-void/10"
        >
          <X className="h-5 w-5" aria-hidden />
        </Button> : null}
      </div>
    </div>
  );
}
