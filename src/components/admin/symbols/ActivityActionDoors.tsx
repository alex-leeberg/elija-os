/**
 * Explaining doors for the activity editor's header pill: "Guided edit" (blue)
 * and "Duplicate" (green). Presentation only — the confirm button calls the
 * workbench's existing actions.
 */
import { ArrowRight, Check, Copy, ListOrdered, Users } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AsyncButton } from "@/components/ui/async-button";
import { LightDrawerCard, LightDrawerShell } from "@/components/ui/light-drawer";

export type ActivityDoor = "guided" | "duplicate" | null;

export function ActivityActionPill({
  onGuided,
  onDuplicate,
}: {
  onGuided: () => void;
  onDuplicate: () => void;
}) {
  const { t } = useTranslation(["planner"]);
  const btn =
    "inline-flex h-full w-11 items-center justify-center text-slate-50 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200";
  return (
    <div className="inline-flex h-11 items-center overflow-hidden rounded-full border border-white/20 bg-white/10">
      <button type="button" className={btn} onClick={onGuided} aria-label={t("planner:conceptEditor.guidedEdit")} title={t("planner:conceptEditor.guidedEdit")}>
        <ListOrdered className="h-5 w-5" />
      </button>
      <span aria-hidden className="h-5 w-px bg-white/25" />
      <button type="button" className={btn} onClick={onDuplicate} aria-label={t("planner:conceptEditor.duplicateDoor.title")} title={t("planner:conceptEditor.duplicateDoor.title")}>
        <Copy className="h-5 w-5" />
      </button>
    </div>
  );
}

export function ActivityActionDoors({
  door,
  onClose,
  label,
  imageUrl,
  onConfirmGuided,
  onConfirmDuplicate,
  layer,
}: {
  door: ActivityDoor;
  onClose: () => void;
  label: string;
  imageUrl?: string | null;
  onConfirmGuided: () => void;
  onConfirmDuplicate: () => Promise<void>;
  layer?: { contentClassName?: string; overlayClassName?: string };
}) {
  const { t } = useTranslation(["planner"]);
  const k = "planner:conceptEditor";
  const thumb = (name: string, badge?: string) => (
    <div className="flex w-28 flex-col items-center gap-2 text-center">
      <div className="relative h-20 w-20 overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-slate-200">
        {imageUrl ? <img src={imageUrl} alt="" className="h-full w-full object-cover" /> : null}
      </div>
      <span className="line-clamp-2 text-base font-semibold text-slate-900">{name}</span>
      {badge ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold uppercase text-emerald-900">
          <Users className="h-3 w-3" aria-hidden />
          {badge}
        </span>
      ) : null}
    </div>
  );
  const steps = [1, 2, 3];
  return (
    <>
      <LightDrawerShell
        open={door === "guided"}
        onOpenChange={(o) => !o && onClose()}
        nested
        hue="blue"
        icon={ListOrdered}
        title={t(`${k}.guidedDoor.title`)}
        description={t(`${k}.guidedDoor.lead`)}
        {...layer}
      >
        <LightDrawerCard>
          <div className="flex flex-col gap-4 p-4">
            <div className="rounded-2xl bg-sky-50 p-4 ring-1 ring-sky-100" aria-hidden>
              <div className="mb-3 flex items-center justify-between text-sm font-semibold text-sky-900">
                <span>{t(`${k}.guidedDoor.stepOf`, { n: 1, total: 7 })}</span>
                <span className="flex gap-1">
                  {Array.from({ length: 7 }).map((_, i) => (
                    <span key={i} className={`h-2 rounded-full ${i === 0 ? "w-5 bg-sky-600" : "w-2 bg-sky-200"}`} />
                  ))}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {steps.map((n) => (
                  <div key={n} className={`flex items-center gap-3 rounded-xl bg-white px-3 py-2 ring-1 ${n === 1 ? "ring-sky-400" : "opacity-60 ring-slate-200"}`}>
                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${n === 1 ? "bg-sky-600 text-white" : "bg-slate-100 text-slate-700"}`}>{n}</span>
                    <span className="text-base text-slate-800">{t(`${k}.guidedDoor.step${n}`)}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-base leading-relaxed text-slate-700">{t(`${k}.guidedDoor.body`)}</p>
            <button type="button" onClick={onConfirmGuided} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-sky-600 px-5 text-base font-semibold text-white hover:bg-sky-700">
              <ListOrdered className="h-5 w-5" />
              {t(`${k}.guidedDoor.confirm`)}
            </button>
          </div>
        </LightDrawerCard>
      </LightDrawerShell>

      <LightDrawerShell
        open={door === "duplicate"}
        onOpenChange={(o) => !o && onClose()}
        nested
        hue="green"
        icon={Copy}
        title={t(`${k}.duplicateDoor.title`)}
        description={t(`${k}.duplicateDoor.lead`)}
        {...layer}
      >
        <LightDrawerCard>
          <div className="flex flex-col gap-4 p-4">
            <div className="flex items-start justify-center gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-100" aria-hidden>
              {thumb(label)}
              <ArrowRight className="mt-8 h-7 w-7 shrink-0 text-emerald-700" />
              {thumb(t(`${k}.duplicateDoor.copyName`, { label }), t(`${k}.duplicateDoor.familyBadge`))}
            </div>
            <ul className="flex flex-col gap-2">
              {(["pictures", "energy", "details", "original"] as const).map((key) => (
                <li key={key} className="flex items-start gap-2 text-base text-slate-700">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden />
                  {t(`${k}.duplicateDoor.${key}`)}
                </li>
              ))}
            </ul>
            <AsyncButton
              onClick={onConfirmDuplicate}
              errorToast={t(`${k}.duplicateDoor.failed`)}
              className="min-h-12 rounded-full bg-emerald-600 px-5 text-base font-semibold text-white hover:bg-emerald-700"
            >
              <Copy className="h-5 w-5" />
              {t(`${k}.duplicateDoor.confirm`)}
            </AsyncButton>
          </div>
        </LightDrawerCard>
      </LightDrawerShell>
    </>
  );
}
