/**
 * PlanTabSkeleton — placeholder for /admin/queue.
 *
 * DOM-matched to the loaded hero (admin.queue.tsx:318-322):
 *   <div class="rounded-2xl border border-border glass-slate p-4 text-card-foreground shadow-sm">
 *     <h2 class="text-2xl font-semibold tracking-tight">Plan</h2>
 *     <p class="mt-1 text-sm text-muted-foreground">Drafts for upcoming days…</p>
 */
import { useTranslation } from "react-i18next";

import { Skeleton } from "@/components/ui/skeleton";

export function PlanTabSkeleton() {
  const { t } = useTranslation(["planner", "live"]);

  return (
    <section
      aria-busy="true"
      aria-label={t("live:routing.loading")}
      className="space-y-4"
    >
      {/* Hero card — pixel-identical to the loaded shell */}
      <div className="rounded-2xl border border-border glass-slate p-4 text-card-foreground shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold tracking-tight">
              {t("planner:queue.title")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("planner:queue.subtitle")}
            </p>
          </div>
        </div>
        <Skeleton className="mt-3 h-8 w-48 rounded-full" />
      </div>

      {/* Timeline blocks — transparent wrappers, page bg shows through */}
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3">
            <div className="w-14 pt-2">
              <Skeleton className="h-3 w-10" />
            </div>
            <div className="flex-1 rounded-2xl border border-border/40 p-3">
              <div className="flex items-center gap-3">
                <Skeleton className="h-12 w-12 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
