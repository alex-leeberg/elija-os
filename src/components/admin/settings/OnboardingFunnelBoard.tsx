/**
 * OnboardingFunnelBoard — the founder's answer to "is the funnel working?".
 *
 * Two jobs, no more: show every paid family and how far they got, and hand the
 * founder a safe way to walk the funnel again. The preview link runs the whole
 * flow against in-memory state, so reviewing it a hundred times writes nothing.
 */
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { AsyncButton } from "@/components/ui/async-button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { getOnboardingFunnelFn, resetOwnOnboardingFn } from "@/server/onboarding.functions";
import type { FunnelSummary } from "@elija-os/core/onboarding/funnelSummary";

export function OnboardingFunnelBoard({
  getAccessToken,
}: {
  getAccessToken: () => Promise<string | null>;
}) {
  const { t } = useTranslation(["settings", "onboarding"]);
  const [summary, setSummary] = useState<FunnelSummary | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const accessToken = await getAccessToken();
      if (!accessToken) return;
      setSummary(
        (await getOnboardingFunnelFn({ data: { accessToken } })) as unknown as FunnelSummary,
      );
    } catch {
      setFailed(true);
    }
  }, [getAccessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="grid gap-4">
      <GlassPanel tone="slate" className="grid gap-3 p-4">
        <p className="text-base leading-relaxed text-slate-700">
          {t("settings:onboardingFunnel.previewHint")}
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href="/welcome?preview=guided"
            className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
          >
            {t("settings:onboardingFunnel.previewGuided")}
          </a>
          <a
            href="/welcome?preview=parked"
            className="inline-flex min-h-11 items-center rounded-full border border-border glass-slate px-5 text-sm font-semibold text-slate-800"
          >
            {t("settings:onboardingFunnel.previewParked")}
          </a>
          <AsyncButton
            variant="secondary"
            className="h-11 rounded-full px-5"
            onClick={async () => {
              const accessToken = await getAccessToken();
              if (!accessToken) return;
              await resetOwnOnboardingFn({ data: { accessToken } });
              await load();
            }}
            successToast={t("settings:onboardingFunnel.resetDone")}
          >
            {t("settings:onboardingFunnel.reset")}
          </AsyncButton>
        </div>
      </GlassPanel>

      {failed ? (
        <p className="text-base text-destructive">{t("settings:onboardingFunnel.failed")}</p>
      ) : null}

      {summary ? (
        <>
          <GlassPanel tone="slate" className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
            <Total label={t("settings:onboardingFunnel.paid")} value={summary.totals.paid} />
            <Total
              label={t("settings:onboardingFunnel.completed")}
              value={summary.totals.completed}
            />
            <Total
              label={t("settings:onboardingFunnel.inProgress")}
              value={summary.totals.inProgress}
            />
            <Total
              label={t("settings:onboardingFunnel.stalled")}
              value={summary.totals.stalled}
            />
          </GlassPanel>

          {summary.entries.length === 0 ? (
            <p className="text-base text-slate-700">{t("settings:onboardingFunnel.empty")}</p>
          ) : (
            <ul className="grid gap-2">
              {summary.entries.map((entry) => (
                <li
                  key={entry.familyId}
                  className="rounded-2xl border border-border glass-slate p-4 text-slate-800"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-base font-semibold">
                      {entry.familyName ?? entry.email ?? entry.familyId}
                    </span>
                    <span className="text-sm font-semibold text-muted-foreground">
                      {entry.percent}%
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t(`onboarding:${entry.step}.title`, { defaultValue: entry.step })}
                    {entry.isComplete ? ` · ${t("settings:onboardingFunnel.completed")}` : ""}
                    {entry.stalled ? ` · ${t("settings:onboardingFunnel.stalled")}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </div>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">{label}</p>
      <p className="text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}
