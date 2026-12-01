/**
 * Night pause: the child is awake at night. The Kid View shows the day again,
 * the bedtime card stays open, and one tap resumes the night. Quick actions
 * insert one activity before the bedtime card through the normal Live insert.
 */
import { Pause, VolumeX, BellOff, MessageCircle, MoonStar } from "lucide-react";

const QUIET = [
  { key: "bear", Icon: VolumeX },
  { key: "sounds", Icon: BellOff },
  { key: "talker", Icon: MessageCircle },
  { key: "dim", Icon: MoonStar },
] as const;
import { useTranslation } from "react-i18next";
import { nightPauseQuickActions } from "@elija-os/core/kid/nightMode";
import { LightDrawerShell } from "@/components/ui/light-drawer";
import { AsyncButton } from "@/components/ui/async-button";
import { UniversalIcon } from "@/components/admin/UniversalIcon";

type Concept = { conceptId: string; label: string; glyph: string };

export function NightPauseDrawer({
  open,
  onOpenChange,
  concepts,
  learned,
  onPause,
  onQuickInsert,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  concepts: readonly Concept[];
  learned: readonly string[];
  onPause: () => Promise<void>;
  onQuickInsert?: (conceptId: string) => Promise<boolean>;
}) {
  const { t } = useTranslation(["live"]);
  const quick = onQuickInsert ? nightPauseQuickActions({ concepts, learned }) : [];
  return (
    <LightDrawerShell
      open={open}
      onOpenChange={onOpenChange}
      hue="violet"
      icon={Pause}
      title={t("live:kidNight.pause.title")}
      description={t("live:kidNight.pause.lead")}
    >
      <div className="grid grid-cols-2 gap-2">
        {QUIET.map(({ key, Icon }) => (
          <div key={key} className="flex min-h-14 items-center gap-2 rounded-2xl border border-violet-100 bg-violet-50 p-3">
            <Icon className="h-5 w-5 shrink-0 text-violet-700" aria-hidden />
            <span className="text-sm font-semibold leading-tight text-slate-800">{t(`live:kidNight.pause.quiet.${key}`)}</span>
          </div>
        ))}
      </div>
      <details className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
        <summary className="min-h-11 cursor-pointer content-center text-base font-semibold text-slate-800">{t("live:kidNight.pause.more")}</summary>
        <ul className="mt-2 space-y-2 text-base leading-relaxed text-slate-700">
          <li>• {t("live:kidNight.pause.point1")}</li>
          <li>• {t("live:kidNight.pause.point2")}</li>
          <li>• {t("live:kidNight.pause.point3")}</li>
          <li>• {t("live:kidNight.pause.point4")}</li>
        </ul>
      </details>
      <AsyncButton
        className="mt-5 min-h-12 w-full rounded-full"
        onClick={async () => {
          await onPause();
          onOpenChange(false);
        }}
        successToast={t("live:kidNight.pause.done")}
        errorToast={t("live:kidNight.pause.failed")}
      >
        <Pause className="h-5 w-5" aria-hidden />
        {t("live:kidNight.pause.cta")}
      </AsyncButton>
      {quick.length ? (
        <div className="mt-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            {t("live:kidNight.pause.quickTitle")}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {quick.map((c) => (
              <AsyncButton
                key={c.conceptId}
                variant="outline"
                className="flex h-auto min-h-24 flex-col gap-1 rounded-2xl bg-white p-2 text-slate-900"
                onClick={async () => {
                  await onPause();
                  await onQuickInsert!(c.conceptId);
                  onOpenChange(false);
                }}
                successToast={t("live:kidNight.pause.quickDone", { label: c.label })}
                errorToast={t("live:kidNight.pause.failed")}
              >
                <UniversalIcon source={{ kind: "concept", conceptId: c.conceptId, fallbackGlyph: c.glyph }} size="md" />
                <span className="line-clamp-2 text-sm font-semibold leading-tight">{c.label}</span>
              </AsyncButton>
            ))}
          </div>
          <p className="mt-2 text-sm text-slate-600">{t("live:kidNight.pause.quickHint")}</p>
        </div>
      ) : null}
    </LightDrawerShell>
  );
}
