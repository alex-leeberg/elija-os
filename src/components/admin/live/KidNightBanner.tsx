/**
 * Parent Live: "{{childName}} ist noch im Nachtmodus" — shaped like an
 * activity row, above the new day's first card. Presentation + one release
 * write only; it never touches the plan.
 */
import { useState } from "react";
import { Moon, Pause, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isBedtimeActivity } from "@elija-os/core/kid/nightMode";
import { AsyncButton } from "@/components/ui/async-button";
import { useKidNightState } from "@/hooks/useKidNightState";
import { NightNoteButton } from "@/components/admin/live/NightNoteButton";
import { NightPauseDrawer } from "@/components/admin/live/NightPauseDrawer";

export function KidNightBanner({
  concepts,
  itemId,
  onQuickInsert,
}: {
  itemId?: string | null;
  onQuickInsert?: (conceptId: string) => Promise<boolean>;
  concepts?: Array<{ conceptId: string; label: string; glyph: string }>;
}) {
  const { t } = useTranslation(["live"]);
  const night = useKidNightState();
  const [pauseOpen, setPauseOpen] = useState(false);
  if (night.banner === "none") return null;
  const bed = concepts?.find((c) => isBedtimeActivity({ label: c.label }));
  const morning = night.banner === "morning";
  const paused = night.paused;
  const pill = "focus-ring inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-base font-semibold shadow-sm transition-colors";
  return (
    <div
      className={paused
        ? "mb-3 rounded-3xl border-2 border-violet-400/70 bg-slate-950 p-3 shadow-lg"
        : "mb-3 rounded-3xl border-2 border-amber-400/60 bg-slate-950 p-3 shadow-lg"}
      data-kid-night-paused={paused ? "true" : undefined}
      data-kid-night-banner={night.banner}
    >
      <div className="flex items-center gap-3">
        <span
          className={paused
            ? "grid h-11 w-9 shrink-0 place-items-center text-violet-200"
            : "grid h-11 w-9 shrink-0 place-items-center text-amber-300"}
          aria-hidden
        >
          {paused ? <Pause className="h-7 w-7" /> : <Moon className="h-7 w-7 fill-current" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-tight text-amber-100">
            {paused ? t("live:kidNight.pausedTitle") : t("live:kidNight.bannerTitle")}
          </p>
          <p className="text-sm leading-snug text-indigo-100">
            {paused ? t("live:kidNight.pausedBody") : morning ? t("live:kidNight.bannerMorning") : t("live:kidNight.bannerEvening")}
          </p>
        </div>
        <NightNoteButton itemId={itemId ?? null} label={bed?.label ?? null} className="border-slate-700 bg-slate-800 text-indigo-100 hover:bg-slate-700" />
      </div>
      <div className="mt-2.5 flex items-center gap-2">
        {paused ? (
          <AsyncButton
            className={`${pill} flex-1 justify-center border-amber-400/50 bg-slate-950 text-amber-200 hover:bg-slate-800`}
            onClick={() => night.resumeNight()}
            successToast={t("live:kidNight.resumed")}
            errorToast={t("live:kidNight.pause.failed")}
          >
            <Moon className="h-4 w-4 fill-current" aria-hidden />
            {t("live:kidNight.resume")}
          </AsyncButton>
        ) : (
          <button
            type="button"
            onClick={() => setPauseOpen(true)}
            className={`${pill} flex-1 justify-center border-violet-400/50 bg-violet-950/60 text-violet-100 hover:bg-violet-900/70`}
          >
            <Pause className="h-4 w-4" aria-hidden />
            {t("live:kidNight.pauseButton")}
          </button>
        )}
        <AsyncButton
          className={`${pill} flex-1 justify-center border-slate-600/70 bg-slate-800 text-slate-100 hover:bg-slate-700`}
          onClick={() => night.releaseNight()}
          successToast={t("live:kidNight.released")}
          errorToast={t("live:kidNight.releaseFailed")}
        >
          <Sun className="h-4 w-4 text-amber-300" aria-hidden />
          {morning ? t("live:kidNight.startDay") : t("live:kidNight.endNight")}
        </AsyncButton>
      </div>
      {pauseOpen ? (
        <NightPauseDrawer
          open
          onOpenChange={setPauseOpen}
          concepts={concepts ?? []}
          learned={night.quickConcepts}
          onPause={() => night.pauseNight()}
          onQuickInsert={onQuickInsert}
        />
      ) : null}
    </div>
  );
}
