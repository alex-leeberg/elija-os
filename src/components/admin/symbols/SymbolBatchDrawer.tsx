/**
 * Batch picture generation drawer — the in-app half of the single-picture
 * generator: model picker, batch presets, live cost sum, and a big progress
 * stage with previews. The job runs on the server, so closing this drawer or
 * the page never stops it; reopening shows the live state.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, ImagePlus, Loader2, PauseCircle } from "lucide-react";

import {
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerNestedRoot,
  DrawerTitle,
} from "@/components/ui/drawer";
import { AsyncButton } from "@/components/ui/async-button";
import { PremiumActionButton } from "@/components/wallet/PremiumActionButton";
import { cn } from "@/lib/utils";
import type { ImageModelOption } from "@elija-os/core/symbols/imageModels";
import { batchPresetsFor, batchProgress, batchTotalFish } from "@elija-os/core/symbols/batchPlan";
import { ImageModelPicker } from "./ImageModelPicker";

export type SymbolBatchJob = {
  id: string;
  status: "running" | "done" | "cancelled" | "paused";
  error: string | null;
  modelKey: string;
  priceFish: number;
  total: number;
  done: number;
  failed: number;
  currentLabel: string | null;
  createdAt: string;
  previews: Array<{ conceptId: string; label: string; url: string | null }>;
};

export function SymbolBatchDrawer({
  open,
  onOpenChange,
  setName,
  missingCount,
  model,
  onModelChange,
  job,
  onStart,
  onCancel,
  onResume,
  onDismiss,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  setName: string;
  missingCount: number;
  model: ImageModelOption;
  onModelChange: (key: string) => void;
  job: SymbolBatchJob | null;
  onStart: (count: number) => Promise<void>;
  onCancel: () => Promise<void>;
  onResume: () => Promise<void>;
  onDismiss: () => void;
}) {
  const { t } = useTranslation(["symbols"]);
  const presets = batchPresetsFor(missingCount);
  const [picked, setPicked] = useState<number | null>(null);
  const [modelOpen, setModelOpen] = useState(false);
  const count = picked && presets.includes(picked) ? picked : presets[0] ?? 0;
  const total = batchTotalFish(count, model.key);
  const active = job && (job.status === "running" || job.status === "paused");
  const finished = job && (job.status === "done" || job.status === "cancelled");
  const showJob = active || finished;
  const progress = job ? batchProgress(job) : null;

  return (
    <DrawerNestedRoot open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="light-drawer light-hue-blue max-h-[92dvh] border-transparent text-slate-800">
        <DrawerHeader className="agent-detail-hero mx-auto w-full max-w-2xl text-left">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden className="light-drawer-chip inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl">
              <ImagePlus className="h-7 w-7" />
            </span>
            <div className="min-w-0 flex-1">
              <DrawerTitle className="text-xl font-bold text-slate-900">{t("symbols:batch.title")}</DrawerTitle>
              <DrawerDescription className="mt-1 text-base text-slate-700">
                {t("symbols:batch.subtitle", { count: missingCount, set: setName })}
              </DrawerDescription>
            </div>
          </div>
        </DrawerHeader>

        <div className="mx-auto w-full max-w-2xl flex-1 space-y-4 overflow-y-auto px-4 pb-6 pt-2 sm:px-6">
          {showJob && job && progress ? (
            <div className="agent-detail-card !p-4" aria-live="polite">
              <div className="relative z-[1] space-y-3">
                <div className="flex items-center gap-2">
                  {job.status === "running" ? (
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin text-sky-600" aria-hidden />
                  ) : job.status === "paused" ? (
                    <PauseCircle className="h-5 w-5 shrink-0 text-amber-600" aria-hidden />
                  ) : (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
                  )}
                  <p className="text-base font-bold text-slate-900">
                    {t(`symbols:batch.status.${job.status}`)}
                  </p>
                  <span className="ml-auto text-base font-bold tabular-nums text-slate-900">
                    {progress.handled}/{job.total}
                  </span>
                </div>
                <div className="h-4 w-full overflow-hidden rounded-full bg-sky-100 ring-1 ring-sky-200">
                  <div
                    className={cn(
                      "h-full rounded-full transition-[width] duration-700",
                      job.status === "paused" ? "bg-amber-400" : job.status === "running" ? "bg-sky-500" : "bg-emerald-500",
                    )}
                    style={{ width: `${Math.max(progress.percent, job.status === "running" ? 3 : 0)}%` }}
                  />
                </div>
                <p className="text-sm text-slate-700">
                  {job.status === "running"
                    ? job.currentLabel
                      ? t("symbols:batch.drawing", { label: job.currentLabel })
                      : t("symbols:batch.preparing")
                    : job.status === "paused"
                      ? t(`symbols:batch.pause.${job.error === "fish-empty" ? "fish" : "gateway"}`)
                      : t("symbols:batch.summary", { done: job.done, failed: job.failed, fish: job.done * job.priceFish })}
                </p>
                {job.status === "running" ? (
                  <p className="text-sm text-slate-600">{t("symbols:batch.background")}</p>
                ) : null}
                {job.failed > 0 && job.status !== "done" ? (
                  <p className="text-sm text-slate-700">{t("symbols:batch.failedCount", { count: job.failed })}</p>
                ) : null}

                {job.previews.length ? (
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {job.previews.map((p) => (
                      <figure key={p.conceptId} className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
                        {p.url ? (
                          <img src={p.url} alt={p.label} className="aspect-square w-full object-cover" loading="lazy" />
                        ) : (
                          <span className="block aspect-square w-full animate-pulse bg-slate-100" aria-hidden />
                        )}
                        <figcaption className="truncate px-1.5 py-1 text-sm font-semibold text-slate-700">{p.label}</figcaption>
                      </figure>
                    ))}
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {job.status === "running" ? (
                    <AsyncButton variant="outline" className="h-11 rounded-full" onClick={onCancel}>
                      {t("symbols:batch.stop")}
                    </AsyncButton>
                  ) : null}
                  {job.status === "paused" ? (
                    <>
                      <AsyncButton className="h-11 rounded-full" onClick={onResume}>
                        {t("symbols:batch.resume")}
                      </AsyncButton>
                      <AsyncButton variant="outline" className="h-11 rounded-full" onClick={onCancel}>
                        {t("symbols:batch.stop")}
                      </AsyncButton>
                    </>
                  ) : null}
                  {finished ? (
                    <>
                      {missingCount > 0 ? (
                        <button
                          type="button"
                          onClick={onDismiss}
                          className="inline-flex h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-slate-800 ring-1 ring-slate-200"
                        >
                          {t("symbols:batch.newBatch")}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          onDismiss();
                          onOpenChange(false);
                        }}
                        className="inline-flex h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-slate-800 ring-1 ring-slate-200"
                      >
                        {t("symbols:batch.close")}
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <div className="agent-detail-card self-start !p-3.5">
              <div className="relative z-[1] space-y-3 rounded-3xl bg-white">
                <div>
                  <p className="text-sm font-bold text-slate-900">{t("symbols:generator.paths.autoTitle")}</p>
                  <p className="mt-0.5 text-sm leading-5 text-slate-600">
                    {t("symbols:batch.perPicture", { count: model.priceFish })}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-600">{t("symbols:batch.howMany")}</p>
                  <div role="radiogroup" className="mt-1.5 flex flex-wrap gap-2">
                    {presets.map((n) => {
                      const isAll = n === missingCount;
                      const selected = n === count;
                      return (
                        <button
                          key={n}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setPicked(n)}
                          className={cn(
                            "inline-flex h-11 min-w-16 items-center justify-center rounded-full px-4 text-sm font-bold ring-1 transition",
                            selected ? "bg-sky-600 text-white ring-sky-600" : "bg-slate-50 text-slate-800 ring-slate-200",
                          )}
                        >
                          {isAll ? t("symbols:batch.all", { count: n }) : n}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2 rounded-2xl bg-sky-50 px-3 py-2.5 ring-1 ring-sky-100">
                  <span className="text-sm text-slate-700">
                    {t("symbols:batch.calc", { count, price: model.priceFish })}
                  </span>
                  <span className="text-lg font-bold tabular-nums text-slate-900">
                    {t("symbols:batch.total", { count: total })}
                  </span>
                </div>
                <PremiumActionButton
                  action="symbol_generation"
                  priceFish={total}
                  tier={model.tier}
                  disabled={count === 0}
                  onClick={() => onStart(count)}
                  className="h-11 w-full px-4 text-sm"
                  loadingText={t("symbols:batch.starting")}
                >
                  {t("symbols:batch.start", { count })}
                </PremiumActionButton>
              </div>
              <ImageModelPicker value={model} open={modelOpen} onOpenChange={setModelOpen} onChange={onModelChange} />
            </div>
          )}
        </div>
      </DrawerContent>
    </DrawerNestedRoot>
  );
}
