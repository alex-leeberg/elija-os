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

      <div className="flex flex-col gap-3">
        {[
          "border-brain-memory-line bg-brain-memory",
          "border-live-preview bg-live-preview",
          "border-brain-memory-line bg-brain-memory-deep",
        ].map((tone, i) => (
          <div key={tone} className={`flex flex-col gap-3 rounded-[22px] border p-4 shadow-brain-card ${tone}`}>
            <Skeleton className={i === 1 ? "h-5 w-28 bg-live-preview-foreground/20" : "h-5 w-28"} />
            <div className={i === 1 ? "h-16 rounded-xl border border-live-preview-foreground/20 bg-live-preview-foreground/10" : "glass-slate h-16 rounded-xl border border-border"} />
            {i !== 1 ? <div className="glass-slate h-16 rounded-xl border border-border" /> : null}
          </div>
        ))}
      </div>
    </section>
  );
}

export function BrainTimelineSkeleton() {
  const { t } = useTranslation(["history", "live"]);

  return (
    <section
      aria-busy="true"
      aria-label={t("live:routing.loading")}
      className="wallet-stack wallet-stack-lower brain-history-skeleton"
    >
      <div className="wallet-stack-slot wallet-underlay-canvas">
        <div className="wallet-stack-card glass-ink ink-tokens text-foreground">
          <div className="wallet-grip" aria-hidden>
            <span className="wallet-grip-bar" />
          </div>
          <div className="wallet-register-body wallet-history-body min-w-0 px-4 sm:px-6">
            <header className="wallet-register-header mb-2">
              <Skeleton className="h-7 w-7 rounded-lg bg-brain-wallet-chip" />
              <Skeleton className="h-6 w-52 max-w-full bg-brain-wallet-chip" />
              <span />
            </header>
            <div className="history-year-rail">
              <Skeleton className="h-11 w-20 shrink-0 rounded-full bg-brain-wallet-chip-strong" />
              <Skeleton className="h-11 w-20 shrink-0 rounded-full bg-brain-wallet-chip" />
              <Skeleton className="h-11 w-20 shrink-0 rounded-full bg-brain-wallet-chip" />
            </div>
            <Skeleton className="my-4 h-5 w-36 bg-brain-wallet-chip" />
            <div className="space-y-2">
              {Array.from({ length: 7 }).map((_, index) => (
                <div key={index} className="history-day-surface min-w-0">
                  <div className="flex min-h-11 items-center gap-3 px-3 py-2">
                    <Skeleton className="h-5 w-24 shrink-0 bg-brain-wallet-chip" />
                    <div className="flex min-w-0 flex-1 gap-1.5">
                      <Skeleton className="h-9 w-9 rounded-lg bg-brain-wallet-chip" />
                      <Skeleton className="h-9 w-9 rounded-lg bg-brain-wallet-chip" />
                      <Skeleton className="h-9 w-9 rounded-lg bg-brain-wallet-chip" />
                    </div>
                    <Skeleton className="h-5 w-10 shrink-0 bg-brain-wallet-chip" />
                  </div>
                  <div className="history-day-energy grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-3 pb-3">
                    <Skeleton className="h-2 min-w-0 rounded-full bg-brain-wallet-chip" />
                    <Skeleton className="h-5 w-10 bg-brain-wallet-chip" />
                    <Skeleton className="h-7 w-12 rounded-full bg-brain-wallet-chip" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
