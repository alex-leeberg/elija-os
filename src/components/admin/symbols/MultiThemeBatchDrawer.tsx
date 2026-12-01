/**
 * Multi-theme generation for the guided creator: draw ONE activity in several
 * themes at once. Presentation only — the workbench owns the server jobs
 * (same batch worker as the theme batch), so closing never stops drawing.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Check, CheckCircle2, Clock, ImageIcon, Loader2, PauseCircle } from "lucide-react";

import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { PremiumActionButton } from "@/components/wallet/PremiumActionButton";
import { cn } from "@/lib/utils";
import { layerClass } from "@elija-os/core/ui/layers";
import type { ImageModelOption } from "@elija-os/core/symbols/imageModels";
import {
  defaultMultiThemeSelection,
  multiThemeEtaSeconds,
  multiThemeProgress,
  multiThemeTotalFish,
} from "@elija-os/core/symbols/multiThemePlan";
import { ImageModelPicker } from "./ImageModelPicker";
import type { SymbolBatchJob } from "./SymbolBatchDrawer";

export type MultiThemeRow = {
  id: string;
  name: string;
  previews: string[];
  pictureUrl: string | null;
  generatable: boolean;
  hasPicture: boolean;
  busy: boolean;
  job: SymbolBatchJob | null;
};

export function MultiThemeBatchDrawer({
  open,
  onOpenChange,
  activityLabel,
  rows,
  loading,
  model,
  onModelChange,
  onStart,
  elevated = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activityLabel: string;
  rows: MultiThemeRow[];
  loading: boolean;
  model: ImageModelOption;
  onModelChange: (key: string) => void;
  onStart: (setIds: string[]) => Promise<void>;
  elevated?: boolean;
}) {
  const { t } = useTranslation("symbols");
  const [picked, setPicked] = useState<string[] | null>(null);
  const [modelOpen, setModelOpen] = useState(false);
  // Only jobs started while this drawer is open count as "this run" — older finished
  // jobs must never hide the picker or lock the parent out of the remaining themes.
  const [openedAt, setOpenedAt] = useState(() => Date.now());
  useEffect(() => {
    if (!open) setPicked(null);
    else setOpenedAt(Date.now());
  }, [open]);

  const activeJobs = rows.map((r) => r.job).filter((j): j is SymbolBatchJob => Boolean(j));
  const live = activeJobs.filter((j) => j.status === "running" || j.status === "paused");
  const progress = multiThemeProgress(live.length ? live : []);
  const selectable = rows.filter((r) => r.generatable && !r.busy && r.job?.status !== "running");
  const selection = (picked ?? defaultMultiThemeSelection(rows)).filter((id) => selectable.some((r) => r.id === id));
  const total = multiThemeTotalFish(selection.length, model.key);
  const eta = multiThemeEtaSeconds(selection.length);
  const toggle = (id: string) =>
    setPicked((cur) => {
      const base = cur ?? selection;
      return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    });
  const allIds = selectable.map((r) => r.id);
  const allOn = allIds.length > 0 && allIds.every((id) => selection.includes(id));
  const sessionJobs = activeJobs.filter((j) => new Date(j.createdAt).getTime() >= openedAt - 5_000);
  const started = live.length > 0 || sessionJobs.length > 0;
  const allFinished = started && live.length === 0 && sessionJobs.length > 0;

  return (
    <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <DrawerContent
        aria-describedby={undefined}
        className={cn("max-h-[90dvh] border-white/10 bg-app-chrome text-white", elevated ? layerClass("talkStudioPicker", "content") : layerClass("stepEditor", "content"))}
        overlayClassName={elevated ? layerClass("talkStudioPicker", "overlay") : layerClass("stepEditor", "overlay")}
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-2xl space-y-5">
            <div className="sticky top-0 z-10 -mx-5 flex items-center justify-between gap-3 bg-app-chrome px-5 pb-2 pt-1">
              <DrawerTitle className="min-w-0 text-2xl font-bold text-white">{t("symbols:guided.multi.title")}</DrawerTitle>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/20"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {t("symbols:guided.themeDrawerBack")}
              </button>
            </div>
            <p className="text-base text-sky-100">{t("symbols:guided.multi.hint", { label: activityLabel })}</p>

            {live.length ? (
              <div className="space-y-3 rounded-3xl bg-white/10 p-4 ring-1 ring-white/15" aria-live="polite">
                <div className="flex items-center gap-2">
                  {progress.running ? (
                    <Loader2 className="h-5 w-5 animate-spin text-sky-200" aria-hidden />
                  ) : progress.paused ? (
                    <PauseCircle className="h-5 w-5 text-amber-300" aria-hidden />
                  ) : (
                    <CheckCircle2 className="h-5 w-5 text-emerald-300" aria-hidden />
                  )}
                  <p className="text-base font-bold text-white">
                    {t(progress.paused ? "symbols:guided.multi.paused" : "symbols:guided.multi.running")}
                  </p>
                  <span className="ml-auto text-base font-bold tabular-nums text-white">
                    {progress.handled}/{progress.total}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={cn("h-full rounded-full transition-[width] duration-700", progress.paused ? "bg-amber-300" : "bg-sky-300")}
                    style={{ width: `${Math.max(progress.percent, progress.running ? 4 : 0)}%` }}
                  />
                </div>
                <p className="text-sm text-sky-100">{t("symbols:guided.multi.background")}</p>
              </div>
            ) : null}

            {loading && !rows.length ? (
              <p className="flex items-center gap-2 text-base text-sky-100">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                {t("symbols:guided.picture.working")}
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-sky-100">{t("symbols:guided.multi.themes")}</p>
                  {allIds.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setPicked(allOn ? [] : allIds)}
                      className="inline-flex h-11 items-center rounded-full bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/20"
                    >
                      {t(allOn ? "symbols:guided.multi.none" : "symbols:guided.multi.all")}
                    </button>
                  ) : null}
                </div>
                {rows.map((row) => {
                  const running = row.job?.status === "running";
                  const justDone = row.job?.status === "done" && row.job.done > 0 && sessionJobs.some((j) => j.id === row.job?.id);
                  const disabled = !row.generatable || row.busy || running || justDone;
                  const on = selection.includes(row.id);
                  const thumb = (justDone ? row.job?.previews[0]?.url : null) ?? row.pictureUrl ?? row.job?.previews[0]?.url ?? row.previews[0] ?? null;
                  const status = running
                    ? t("symbols:guided.multi.drawing")
                    : row.job?.status === "done" && row.job.done > 0
                      ? t("symbols:guided.multi.justDone")
                      : row.busy
                        ? t("symbols:guided.multi.busy")
                        : !row.generatable
                          ? t("symbols:guided.multi.photoOnly")
                          : row.hasPicture
                            ? t("symbols:guided.multi.hasPicture")
                            : t("symbols:guided.multi.noPicture");
                  return (
                    <button
                      key={row.id}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      disabled={disabled}
                      onClick={() => toggle(row.id)}
                      className={cn(
                        "flex min-h-16 w-full items-center gap-3 rounded-3xl p-3 text-left ring-2 transition-colors",
                        on ? "bg-white text-slate-900 ring-sky-300" : "bg-white/10 text-white ring-white/10 hover:bg-white/15",
                        justDone ? "bg-emerald-500/15 text-white ring-emerald-300/60" : disabled && "opacity-60",
                      )}
                    >
                      <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl", on ? "bg-slate-100" : "bg-white/10")}>
                        {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" /> : <ImageIcon className="h-5 w-5" aria-hidden />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-lg font-bold">{row.name}</span>
                        <span className={cn("block text-sm", justDone ? "font-semibold text-emerald-200" : on ? "text-slate-700" : "text-sky-100")}>{status}</span>
                      </span>
                      {running ? (
                        <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden />
                      ) : justDone ? (
                        <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-300" aria-hidden />
                      ) : started ? null : (
                        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-2", on ? "bg-sky-600 text-white ring-sky-600" : "ring-white/40")}>
                          {on ? <Check className="h-4 w-4" aria-hidden /> : null}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {allFinished ? (
              <div className="sticky bottom-0 space-y-3 rounded-3xl bg-white p-4 text-slate-900" aria-live="polite">
                <p className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <CheckCircle2 className="h-6 w-6 text-emerald-600" aria-hidden />
                  {t("symbols:guided.multi.allDone")}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 text-base font-bold text-white hover:bg-emerald-700"
                >
                  <Check className="h-5 w-5" aria-hidden />
                  {t("symbols:guided.multi.finish")}
                </button>
              </div>
            ) : started ? null : (
            <div className="space-y-3 rounded-3xl bg-white p-4 text-slate-900">
              <ImageModelPicker value={model} open={modelOpen} onOpenChange={setModelOpen} onChange={onModelChange} />
              <div className="flex items-baseline justify-between gap-2 rounded-2xl bg-sky-50 px-3 py-2.5 ring-1 ring-sky-100">
                <span className="text-sm text-slate-700">
                  {t("symbols:batch.calc", { count: selection.length, price: model.priceFish })}
                </span>
                <span className="text-lg font-bold tabular-nums text-slate-900">{t("symbols:batch.total", { count: total })}</span>
              </div>
              {selection.length ? (
                <p className="flex items-center gap-2 text-sm text-slate-700">
                  <Clock className="h-4 w-4 shrink-0" aria-hidden />
                  {t("symbols:guided.multi.eta", { seconds: eta })}
                </p>
              ) : null}
              <PremiumActionButton
                action="symbol_generation"
                priceFish={total}
                tier={model.tier}
                disabled={selection.length === 0}
                onClick={() => onStart(selection)}
                className="h-12 w-full px-4 text-base"
                loadingText={t("symbols:batch.starting")}
              >
                {t("symbols:guided.multi.start", { count: selection.length })}
              </PremiumActionButton>
            </div>
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
