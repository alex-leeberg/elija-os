import { EyeOff, Lock, RefreshCw, ShieldCheck, ShieldAlert, Siren, Users } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

type PillarKey = "tenant" | "autonomy" | "recovery" | "encryption" | "ai-privacy" | "changes" | "contact";

const PILLARS: Array<{ key: PillarKey; icon: typeof ShieldCheck }> = [
  { key: "tenant", icon: Users },
  { key: "autonomy", icon: ShieldCheck },
  { key: "recovery", icon: RefreshCw },
  { key: "encryption", icon: Lock },
  { key: "ai-privacy", icon: EyeOff },
  { key: "changes", icon: ShieldAlert },
  { key: "contact", icon: Siren },
];

/**
 * Shared trust-page content. Rendered both on the public `/security` route
 * and inside the in-app Settings drawer, so the two never drift.
 *
 * Only app-visible controls and platform capabilities are stated here — no
 * certification claims, no scanner output, no finding counts.
 */
export function SecurityTrustContent({
  variant = "page",
  className,
}: {
  variant?: "page" | "drawer";
  className?: string;
}) {
  const { t } = useTranslation("security");
  const isPage = variant === "page";

  return (
    <div className={cn("space-y-6", className)}>
      <header className={cn("space-y-3", isPage && "text-center")}>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">
          {t("page.eyebrow")}
        </p>
        {isPage ? (
          <h1 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
            {t("page.title")}
          </h1>
        ) : (
          <h2 className="text-xl font-bold tracking-tight">{t("page.title")}</h2>
        )}
        <p
          className={cn(
            "text-sm leading-relaxed text-muted-foreground",
            isPage && "mx-auto max-w-2xl text-base",
          )}
        >
          {t("page.subtitle")}
        </p>
      </header>

      <div className={cn("grid gap-4", isPage && "sm:grid-cols-2")}>
        {PILLARS.map(({ key, icon: Icon }) => {
          const bullets = t(`pillars.${key}.bullets`, { returnObjects: true }) as string[];
          return (
            <section
              key={key}
              className="rounded-2xl border border-border glass-slate p-5 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-4.5 w-4.5" aria-hidden />
                </span>
                <div className="min-w-0 space-y-2">
                  <h3 className="text-base font-semibold text-foreground">
                    {t(`pillars.${key}.title`)}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {t(`pillars.${key}.body`)}
                  </p>
                  <ul className="space-y-1.5 pt-1">
                    {(Array.isArray(bullets) ? bullets : []).map((line) => (
                      <li key={line} className="flex gap-2 text-sm text-foreground/80">
                        <span
                          aria-hidden
                          className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary/60"
                        />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <footer className="space-y-2 rounded-2xl border border-border glass-slate p-5">
        <p className="text-sm leading-relaxed text-muted-foreground">{t("page.disclaimer")}</p>
        <p className="text-sm font-medium text-muted-foreground/80">{t("page.updated")}</p>
      </footer>
    </div>
  );
}
