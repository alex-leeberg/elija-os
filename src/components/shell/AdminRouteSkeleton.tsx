import { BrainTimelineSkeleton } from "@/components/admin/skeletons/LifeTimelineSkeleton";
import { LiveTabSkeleton } from "@/components/admin/skeletons/LiveTabSkeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { GlassPanel } from "@/components/ui/glass-panel";
import { useTranslation } from "react-i18next";

import type { AdminPrimarySection } from "@/lib/navigation/adminNavigationTransition";

export function PlanHubRouteSkeleton() {
  const { t } = useTranslation(["live"]);
  return (
    <section aria-busy="true" aria-label={t("live:routing.loading")} className="space-y-2.5 pt-1 pb-32">
      <GlassPanel className="rounded-2xl p-4">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="mt-3 h-16 w-full rounded-xl" />
      </GlassPanel>
      {[0, 1].map((index) => (
        <GlassPanel key={index} className="rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-2/5" />
              <Skeleton className="h-3.5 w-3/5" />
            </div>
          </div>
        </GlassPanel>
      ))}
      <div className="grid grid-cols-2 gap-2.5">
        {[0, 1].map((index) => (
          <GlassPanel key={index} className="rounded-2xl p-4">
            <Skeleton className="h-11 w-11 rounded-xl" />
            <Skeleton className="mt-4 h-5 w-3/4" />
            <Skeleton className="mt-2 h-3.5 w-full" />
          </GlassPanel>
        ))}
      </div>
    </section>
  );
}

export function SettingsRouteSkeleton() {
  const { t } = useTranslation(["settings", "live"]);
  return (
    <section aria-busy="true" aria-label={t("live:routing.loading")} className="space-y-6 pb-6">
      <header className="px-1">
        <h2 className="text-3xl font-bold tracking-tight text-foreground">{t("settings:header.title")}</h2>
      </header>
      <GlassPanel className="rounded-2xl p-4">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="mt-3 h-20 w-full rounded-xl" />
      </GlassPanel>
      {[0, 1, 2].map((group) => (
        <GlassPanel key={group} className="overflow-hidden rounded-2xl">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center gap-3 border-b border-border/40 p-3 last:border-b-0">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
            </div>
          ))}
        </GlassPanel>
      ))}
    </section>
  );
}

export function AdminRouteSkeleton({ section }: { section: AdminPrimarySection }) {
  if (section === "live") return <LiveTabSkeleton />;
  if (section === "brain") return <BrainTimelineSkeleton />;
  if (section === "settings") return <SettingsRouteSkeleton />;
  return <PlanHubRouteSkeleton />;
}