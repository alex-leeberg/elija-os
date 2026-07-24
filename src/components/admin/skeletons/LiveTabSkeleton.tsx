/**
 * LiveTabSkeleton — Apple-style placeholder for /admin/live.
 *
 * DOM-matched to the loaded view (LiveBiometricsCard + admin.live header):
 *   • Vitals container: rounded-2xl border border-zinc-800/80 bg-zinc-950 p-3
 *     ring-1 ring-zinc-800/60 shadow-sm  (NOT bg-card — that's a flash)
 *   • Three columns divided by border-l border-zinc-800/80
 *   • Icon colors + text-[10px] uppercase tracking-wide labels are real
 *   • "Live Plan" h2 is real: text-lg font-semibold text-primary
 *   • Timeline rows sit directly on the page bg (no card surface)
 */
import { useTranslation } from "react-i18next";
import { Heart, Droplet, Moon } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function LiveTabSkeleton() {
  const { t } = useTranslation(["live"]);

  const cols = [
    { Icon: Heart,   color: "text-rose-400",   label: t("live:biometrics.hrLabel") },
    { Icon: Droplet, color: "text-sky-400",    label: t("live:biometrics.spo2Label") },
    { Icon: Moon,    color: "text-indigo-300", label: t("live:biometrics.readinessLabel") },
  ];

  return (
    <section
      aria-busy="true"
      aria-label={t("live:routing.loading")}
      className="space-y-2 pb-[calc(6rem+env(safe-area-inset-bottom))]"
    >
      {/* Vitals — exact LiveBiometricsCard shell */}
      <div className="relative w-full rounded-2xl border border-zinc-800/80 bg-zinc-950 p-3 text-zinc-100 shadow-sm ring-1 ring-zinc-800/60">
        <div className="grid grid-cols-3 gap-2">
          {cols.map(({ Icon, color, label }, i) => (
            <div
              key={label}
              className={cn("flex flex-col", i > 0 && "border-l border-zinc-800/80 pl-2")}
            >
              <div className="flex items-center gap-1 text-zinc-500">
                <Icon className={cn("h-3.5 w-3.5", color)} aria-hidden />
                <span className="text-[10px] uppercase tracking-wide">{label}</span>
              </div>
              <Skeleton className="mt-1 h-6 w-12 bg-zinc-800/70" />
              <Skeleton className="mt-2 h-2 w-10 bg-zinc-800/50" />
            </div>
          ))}
        </div>
      </div>

      {/* Real H2 — pixel-identical to the loaded "Live Plan" title */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-primary">
          {t("live:routing.title")}
        </h2>
      </div>

      {/* Timeline rows — transparent wrappers so the page bg shows through;
          no card-color flash when real rows mount. */}
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-border/30 p-3"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="h-12 w-12 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
