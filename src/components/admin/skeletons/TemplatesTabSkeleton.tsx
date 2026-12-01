/**
 * TemplatesTabSkeleton — placeholder for /admin/templates.
 *
 * Matches real header (admin.templates.tsx:292):
 *   <h2 class="text-base font-semibold">Vorlagen</h2>
 */
import { useTranslation } from "react-i18next";

import { Skeleton } from "@/components/ui/skeleton";

export function TemplatesTabSkeleton() {
  const { t } = useTranslation(["planner", "live"]);

  return (
    <section
      aria-busy="true"
      aria-label={t("live:routing.loading")}
      className="space-y-3"
    >
      <h2 className="text-base font-semibold">{t("planner:templates.title")}</h2>

      {/* Editor card — matches the real templates card surface */}
      <div className="rounded-2xl border border-border glass-slate p-3 text-card-foreground shadow-sm">
        <div className="mb-3 flex gap-1.5">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-7 w-9 rounded-full" />
          ))}
        </div>

        <div className="space-y-2">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </section>
  );
}
