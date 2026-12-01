import { Loader2, Play, Square } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useClipPlayback } from "@/lib/voice/useClipPlayback";
import { cn } from "@/lib/utils";

/** Play → spinner until sound starts → Stop. Same in wheel, record bubble and history. */
export function ClipPlayButton({ id, resolveUrl, className }: { id: string; resolveUrl: () => Promise<string | null>; className?: string }) {
  const { t } = useTranslation(["live"]);
  const { phase, toggle } = useClipPlayback(id, resolveUrl);
  const label =
    phase === "playing" ? t("live:parentTalk.parent.stopListen") : phase === "loading" ? t("live:parentTalk.parent.loadingAudio") : t("live:parentTalk.parent.listen");
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        toggle();
      }}
      aria-label={label}
      aria-pressed={phase !== "idle"}
      className={cn("focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-foreground/15 text-foreground", className)}
    >
      {phase === "loading" ? (
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
      ) : phase === "playing" ? (
        <Square className="h-4 w-4" fill="currentColor" aria-hidden />
      ) : (
        <Play className="h-5 w-5" fill="currentColor" aria-hidden />
      )}
    </button>
  );
}
