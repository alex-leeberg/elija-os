/**
 * The three bear appearances with a live preview of exactly what the child
 * sees (portrait or talking video + brown speech bubble). Shared by the Kid
 * View Pro drawer and the parent "Kinderansicht steuern" drawer.
 */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Film, Image as ImageIcon, VolumeX } from "lucide-react";

import personaAsset from "@/assets/branding/bear_persona_kid.jpeg.asset.json";
import videoAsset from "@/assets/branding/bear_persona_talking.mp4.asset.json";
import { TalkSpeakingWave } from "@/components/kid/TalkSpeakingWave";
import { BEAR_PRESENCE_MODES, type BearPresenceMode } from "@elija-os/core/kid/bearPresence";
import { cn } from "@/lib/utils";

const ICON = { off: VolumeX, picture: ImageIcon, animated: Film } as const;

export function BearPresencePreview({ mode }: { mode: BearPresenceMode }) {
  const { t } = useTranslation(["live"]);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = videoRef.current;
    if (!v || mode !== "animated") return;
    v.muted = true;
    void v.play().catch(() => { /* poster stays */ });
  }, [mode]);
  return (
    <div className="relative overflow-hidden rounded-3xl bg-elija-void p-4" aria-hidden>
      <div className="flex items-end gap-3">
        {mode === "off" ? (
          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full border-4 border-dashed border-elija-foreground/40 text-elija-foreground/80">
            <VolumeX className="h-8 w-8" />
          </span>
        ) : (
          <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-4 border-elija-timer bg-elija-foreground">
            {mode === "animated" ? (
              <video ref={videoRef} src={videoAsset.url} poster={personaAsset.url} autoPlay loop muted playsInline preload="metadata" disablePictureInPicture className="h-full w-full object-cover" />
            ) : (
              <img src={personaAsset.url} alt="" className="h-full w-full object-cover" />
            )}
          </span>
        )}
        <span className="bubble-bear-update chat-bubble mb-2 min-w-0 flex-1 px-4 py-3">
          <span className="bubble-bear-update-title block text-base font-semibold leading-snug">{t("live:bearPresence.previewLine")}</span>
          {mode === "off" ? null : <TalkSpeakingWave active label="" className="mt-1 h-4" />}
        </span>
      </div>
      <p className="mt-3 text-sm font-semibold uppercase tracking-wide text-elija-foreground/80">{t(`live:bearPresence.previewCaption.${mode}`)}</p>
    </div>
  );
}

export function BearPresencePicker({ mode, onChange, disabled }: { mode: BearPresenceMode; onChange: (m: BearPresenceMode) => void; disabled?: boolean }) {
  const { t } = useTranslation(["live"]);
  return (
    <div className="space-y-3">
      <BearPresencePreview mode={mode} />
      <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t("live:bearPresence.title")}>
        {BEAR_PRESENCE_MODES.map((m) => {
          const Icon = ICON[m];
          const active = m === mode;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(m)}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-2xl border bg-white p-3 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300 disabled:opacity-60 sm:flex-col sm:items-start",
                active ? "border-sky-500 ring-2 ring-sky-400" : "border-slate-200",
              )}
            >
              <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full", active ? "bg-sky-100 text-sky-800" : "bg-slate-100 text-slate-700")}>
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-base font-semibold text-slate-900">{t(`live:bearPresence.modes.${m}.label`)}</span>
                <span className="block text-sm leading-snug text-slate-700">{t(`live:bearPresence.modes.${m}.hint`)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
