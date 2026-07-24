/**
 * LifeTimelineSkeleton — placeholder for /admin/timeline.
 *
 * Matches real header (TimelineShellHeader.tsx:81):
 *   <h2 class="flex-1 truncate text-xl font-semibold tracking-tight sm:text-2xl">
 */
import { useTranslation } from "react-i18next";

import { Skeleton } from "@/components/ui/skeleton";

export function LifeTimelineSkeleton() {
  const { t } = useTranslation(["history", "live"]);

  return (
    <section
      aria-busy="true"
      aria-label={t("live:routing.loading")}
      className="flex flex-1 flex-col gap-5 pb-12"
    >
      <header className="flex items-center gap-2 min-w-0">
        <h2 className="flex-1 truncate text-xl font-semibold tracking-tight sm:text-2xl">
          {t("history:timeline.title", { defaultValue: "Life Timeline" })}
        </h2>
      </header>

      {/* Mindmap card — real surface tokens */}
      <div className="h-32 rounded-2xl border border-border bg-card text-card-foreground shadow-sm" />

      {/* Day sections */}
      <div className="flex flex-col gap-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-3">
            <Skeleton className="h-5 w-28" />
            <div className="h-16 rounded-2xl border border-border bg-card text-card-foreground shadow-sm" />
            <div className="h-16 rounded-2xl border border-border bg-card text-card-foreground shadow-sm" />
          </div>
        ))}
      </div>
    </section>
  );
}
