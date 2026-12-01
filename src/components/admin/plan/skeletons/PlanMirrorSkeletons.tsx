/**
 * Mirror skeletons for the Plan section.
 *
 * Rule: a skeleton is the real page with its text swapped for shimmer. These
 * are built from the exact same primitives the loaded surfaces use
 * (`SurfaceCard`, `SectionHeader`, pill geometry), so layout stays in sync and
 * nothing shifts when data lands.
 */

import { useTranslation } from "react-i18next";

import { SectionHeader } from "@/components/admin/symbols/ui/SectionHeader";
import { SurfaceCard } from "@/components/admin/symbols/ui/SurfaceCard";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Shared busy wrapper so every Plan skeleton announces itself identically. */
function Busy({ children, className }: { children: React.ReactNode; className?: string }) {
  const { t } = useTranslation(["live"]);
  return (
    <section aria-busy="true" aria-label={t("live:routing.loading")} className={className}>
      {children}
    </section>
  );
}

/** Pill-shaped shimmer, matching `Pill` size tokens. */
function PillSkeleton({ w = "w-20", sm = false }: { w?: string; sm?: boolean }) {
  return <Skeleton className={cn("rounded-full", sm ? "h-7" : "h-9", w)} />;
}

/** A `SurfaceCard` row with a title, subline and trailing action — "Orte", "Tag-Icons". */
function ConfigRowSkeleton({ titleWidth }: { titleWidth: string }) {
  return (
    <SurfaceCard className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-5">
      <div className="min-w-0 space-y-2">
        <Skeleton className={cn("h-5", titleWidth)} />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
      <Skeleton className="h-5 w-24 rounded-full" />
    </SurfaceCard>
  );
}

/** Aktivitäten drawer: config rows, filter card, then concept list cards. */
export function ActivitiesSkeleton() {
  return (
    <Busy className="space-y-6">
      <div className="flex items-center justify-end">
        <Skeleton className="h-10 w-40 rounded-full" />
      </div>

      <ConfigRowSkeleton titleWidth="w-44" />
      <ConfigRowSkeleton titleWidth="w-56" />

      <SurfaceCard className="space-y-4">
        <Skeleton className="h-3 w-32" />
        <div className="flex gap-2 overflow-hidden">
          <PillSkeleton w="w-16" />
          <PillSkeleton w="w-28" />
          <PillSkeleton w="w-40" />
        </div>
        <div className="flex items-center gap-2 overflow-hidden">
          <Skeleton className="h-3 w-16" />
          <PillSkeleton w="w-16" />
          <PillSkeleton w="w-28" />
          <PillSkeleton w="w-28" />
        </div>
      </SurfaceCard>

      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <SurfaceCard key={i} className="space-y-3">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0 space-y-2">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-4 w-24" />
              </div>
              <div className="flex shrink-0 gap-2">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-10 w-10 rounded-full" />
              </div>
            </div>
            <PillSkeleton sm w="w-56" />
            <div className="flex gap-2">
              <PillSkeleton sm w="w-20" />
              <PillSkeleton sm w="w-24" />
            </div>
          </SurfaceCard>
        ))}
      </div>
    </Busy>
  );
}

/** Routinen drawer: display toggle card, then routine cards. */
export function RoutinesSkeleton() {
  return (
    <Busy className="space-y-6">
      <SurfaceCard className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0 space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-3/4" />
        </div>
        <Skeleton className="h-7 w-12 rounded-full" />
      </SurfaceCard>

      <SectionHeader
        title={<Skeleton className="h-6 w-36" />}
        subtitle={<Skeleton className="mt-1 h-3.5 w-52" />}
        action={<Skeleton className="h-10 w-32 rounded-full" />}
      />

      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <SurfaceCard
            key={i}
            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3"
          >
            <Skeleton className="h-11 w-11 rounded-2xl" />
            <div className="min-w-0 space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3.5 w-28" />
            </div>
            <PillSkeleton sm w="w-16" />
          </SurfaceCard>
        ))}
      </div>
    </Busy>
  );
}

/** Theme Store drawer: primary action, filter pills, then set cards. */
export function SetsSkeleton() {
  return (
    <Busy className="space-y-4">
      <div className="flex justify-end">
        <Skeleton className="h-11 w-36 rounded-full" />
      </div>

      <div className="flex gap-2 overflow-hidden">
        <PillSkeleton w="w-16" />
        <PillSkeleton w="w-24" />
        <PillSkeleton w="w-28" />
        <PillSkeleton w="w-20" />
      </div>

      {[0, 1].map((i) => (
        <SurfaceCard key={i} className="space-y-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
            <div className="min-w-0 space-y-2">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-3.5 w-2/3" />
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((j) => (
              <Skeleton key={j} className="aspect-square w-[68px] shrink-0 rounded-2xl" />
            ))}
          </div>
          <div className="flex gap-2">
            <PillSkeleton sm w="w-24" />
            <PillSkeleton sm w="w-20" />
          </div>
        </SurfaceCard>
      ))}
    </Busy>
  );
}

/** /admin/plan/templates: compact spoke header, weekday pills, template rows. */
export function TemplatesSkeleton() {
  return (
    <Busy className="space-y-3">
      <div className="flex items-end justify-between gap-2 px-1 pt-1">
        <div className="min-w-0 space-y-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-6 w-40" />
        </div>
        <Skeleton className="h-10 w-28 rounded-full" />
      </div>

      <SurfaceCard className="space-y-4 p-4">
        <div className="flex gap-1.5">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-9 rounded-full" />
          ))}
        </div>
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
              <Skeleton className="h-11 w-11 rounded-2xl" />
              <div className="min-w-0 space-y-2">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-4 w-10" />
            </div>
          ))}
        </div>
      </SurfaceCard>
    </Busy>
  );
}

/** /admin/plan/day: spoke header, day selector, timeline rows. */
export function DayPlanSkeleton() {
  return (
    <Busy className="space-y-4">
      <div className="flex items-end justify-between gap-2 px-1 pt-1">
        <div className="min-w-0 space-y-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-6 w-44" />
        </div>
        <Skeleton className="h-10 w-10 rounded-full" />
      </div>

      <div className="flex gap-2">
        <PillSkeleton w="w-24" />
        <PillSkeleton w="w-20" />
      </div>

      <div className="space-y-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex gap-3">
            <div className="w-14 pt-3">
              <Skeleton className="h-3.5 w-10" />
            </div>
            <SurfaceCard className="flex-1 p-3">
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                <Skeleton className="h-12 w-12 rounded-2xl" />
                <div className="min-w-0 space-y-2">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
                <Skeleton className="h-8 w-8 rounded-full" />
              </div>
            </SurfaceCard>
          </div>
        ))}
      </div>
    </Busy>
  );
}
