/**
 * ImageWorkProgress — inline, popup-free progress for picture work
 * (AI generation or upload). Sits exactly where the buttons were (same 44px
 * height) so rows never grow; rotating text explains why it takes time.
 */
import { useEffect, useState } from "react";
import { Check, ImagePlus, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

export type ImageWorkKind = "generate" | "upload" | "done";

const STEPS: Record<"generate" | "upload", string[]> = {
  generate: ["prepare", "style", "drawing", "details", "saving"],
  upload: ["optimize", "uploading", "saving"],
};

export function ImageWorkProgress({ kind, className }: { kind: ImageWorkKind; className?: string }) {
  const { t } = useTranslation(["symbols"]);
  const [step, setStep] = useState(0);
  useEffect(() => {
    setStep(0);
    if (kind === "done") return;
    const steps = STEPS[kind];
    const id = window.setInterval(
      () => setStep((s) => Math.min(s + 1, steps.length - 1)),
      kind === "generate" ? 6000 : 2500,
    );
    return () => window.clearInterval(id);
  }, [kind]);

  if (kind === "done") {
    return (
      <div role="status" className={cn("flex h-11 w-full items-center justify-center gap-2 rounded-full bg-emerald-100 px-4 text-sm font-bold text-emerald-900 ring-1 ring-emerald-300", className)}>
        <Check className="h-4 w-4" aria-hidden />
        {t("symbols:progress.done")}
      </div>
    );
  }
  const key = STEPS[kind][step];
  return (
    <div role="status" aria-live="polite" className={cn("relative flex h-11 w-full items-center gap-2 overflow-hidden rounded-full bg-sky-50 px-4 text-sm font-semibold text-sky-900 ring-1 ring-sky-200", className)}>
      <span aria-hidden className="image-work-bar absolute inset-x-0 bottom-0 h-1" />
      {kind === "generate" ? <ImagePlus className="h-4 w-4 shrink-0 animate-pulse" aria-hidden /> : <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />}
      <span className="truncate">{t(`symbols:progress.${kind}.${key}`)}</span>
      {kind === "generate" ? <span className="ml-auto hidden shrink-0 text-xs font-bold uppercase tracking-wide text-sky-700 sm:inline">{t("symbols:progress.hint")}</span> : null}
    </div>
  );
}
