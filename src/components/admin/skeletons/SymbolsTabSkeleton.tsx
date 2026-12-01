/**
 * SymbolsTabSkeleton — placeholder for /admin/symbols.
 *
 * Matches real header (admin.symbols.tsx:1035):
 *   <h2 class="text-2xl font-semibold tracking-normal">Symbols</h2>
 */
import { useTranslation } from "react-i18next";

import { Skeleton } from "@/components/ui/skeleton";

export function SymbolsTabSkeleton() {
  const { t } = useTranslation(["symbols", "live"]);

  return (
    <section
      aria-busy="true"
      aria-label={t("live:routing.loading")}
      className="space-y-6"
    >
      <h2 className="text-2xl font-semibold tracking-normal">
        {t("symbols:title", { defaultValue: "Symbols" })}
      </h2>

      {/* Concept grid — match real card surface tokens */}
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-border glass-slate p-3 text-card-foreground shadow-sm"
          >
            <Skeleton className="mb-2 aspect-square w-full rounded-xl" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ))}
      </div>
    </section>
  );
}
