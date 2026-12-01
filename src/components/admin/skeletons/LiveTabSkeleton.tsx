/**
 * LiveTabSkeleton — placeholder for /admin/live, shaped like the loaded page:
 * fading past card, "Zuvor" marker, dark Now box with toolbox, "Danach"
 * marker and upcoming rows. Real words render immediately; only values pulse.
 */
import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function Marker({ direction }: { direction: "before" | "after" }) {
  const { t } = useTranslation(["planner"]);
  return (
    <div className={cn("flex items-center gap-2 px-12", direction === "before" ? "pb-2 pt-4" : "pb-3 pt-2")}>
      <div className="h-px flex-1 bg-foreground/15" />
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
        {direction === "before" ? <ChevronUp className="h-3.5 w-3.5" aria-hidden /> : null}
        <span className="inline-flex h-[1.15rem] w-[1.15rem] animate-pulse rounded-full border border-primary/45 bg-primary/15" />
        {t(direction === "before" ? "planner:nowLine.beforeLabel" : "planner:nowLine.afterLabel")}
        {direction === "after" ? <ChevronDown className="h-3.5 w-3.5" aria-hidden /> : null}
      </span>
      <div className="h-px flex-1 bg-foreground/15" />
    </div>
  );
}

function RowCard({ className }: { className?: string }) {
  return (
    <div className={cn("flex h-20 min-w-0 flex-1 items-stretch overflow-hidden rounded-2xl border border-foreground/10 bg-foreground/15", className)}>
      <Skeleton className="w-24 shrink-0 rounded-none bg-foreground/10" />
      <div className="flex flex-1 flex-col justify-center gap-2 px-4">
        <Skeleton className="h-4 w-1/2 bg-foreground/15" />
        <Skeleton className="h-6 w-12 rounded-full bg-foreground/15" />
      </div>
    </div>
  );
}

export function LiveTabSkeleton() {
  const { t } = useTranslation(["live", "planner"]);
  return (
    <section
      aria-busy="true"
      aria-label={t("live:routing.loading")}
      className="pb-[calc(6rem+env(safe-area-inset-bottom))]"
    >
      <div aria-hidden className="mx-auto w-full md:max-w-4xl">
        {/* Past preview — half card fading upward */}
        <div
          className="flex h-11 flex-col justify-end overflow-hidden pl-14"
          style={{
            WebkitMaskImage: "linear-gradient(to bottom, transparent, black 60%)",
            maskImage: "linear-gradient(to bottom, transparent, black 60%)",
          }}
        >
          <RowCard className="flex-none" />
        </div>

        <Marker direction="before" />

        {/* Now box — same near-black surface, primary rim and glow as the real one */}
        <div className="pointer-events-none mt-2 overflow-hidden rounded-3xl border border-primary/55 shadow-lg" style={{ background: "var(--now-surface)", boxShadow: "0 0 0 1px color-mix(in oklab, var(--primary) 20%, transparent), 0 18px 40px -22px var(--primary)" }}>
          <div className="flex items-center gap-3 p-3">
            <span className="live-command-control h-11 w-11 shrink-0 rounded-full border md:w-56" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold leading-tight text-primary">{t("planner:nowLine.nowLabel")}</p>
              <Skeleton className="mt-1 h-3.5 w-20 bg-foreground/15" />
            </div>
            <span className="live-command-control flex h-11 w-11 shrink-0 items-center gap-2 rounded-full border p-1 md:w-56">
              <Skeleton className="h-9 w-9 shrink-0 rounded-full bg-foreground/15" />
              <Skeleton className="hidden h-3.5 flex-1 bg-foreground/15 md:block" />
            </span>
            <div className="live-command-control flex h-11 w-36 shrink-0 items-center gap-2 rounded-full border p-1 md:w-60">
              <span className="live-command-energy h-full flex-1 animate-pulse rounded-full" />
              <span className="w-6" />
            </div>
          </div>
          <div className="flex gap-2 border-t border-foreground/10 p-2">
            <div className="live-skeleton-talk w-10 shrink-0 rounded-2xl" />
            <div className="min-w-0 flex-1 overflow-hidden rounded-2xl border border-primary/40 bg-foreground/15">
              <RowCard className="rounded-none border-0 bg-transparent" />
              <div className="flex items-center gap-2 border-t border-foreground/15 bg-foreground/10 p-3">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="h-11 w-11 rounded-full border border-foreground/25 bg-foreground/5" />
                ))}
                <span className="flex-1" />
                {[0, 1].map((i) => (
                  <span key={i} className="h-11 w-11 rounded-full border border-foreground/25 bg-foreground/5" />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4">
          <Marker direction="after" />
        </div>

        {/* Upcoming rows */}
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-12 shrink-0 space-y-1.5">
                <Skeleton className="h-3.5 w-10 bg-foreground/15" />
                <Skeleton className="h-3 w-6 bg-foreground/10" />
              </div>
              <RowCard />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
