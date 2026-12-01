import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { PackagePlus, Users } from "lucide-react";

import { AsyncButton } from "@/components/ui/async-button";
import {
  previewStandardDistribution,
  runStandardDistribution,
  syncStandardContentNow,
} from "@/server/standardDistribution.functions";
import type { StandardDistributionResult } from "@elija-os/core/content/standardDistribution";

/**
 * "Neue Standard-Aktivitäten verteilen" — Stage 2 of the curation promise.
 *
 * Shows the dry run FIRST (what would land in which family), then lets the
 * founder release it. The run is additive: nothing a family changed is ever
 * overwritten, and keys they deleted stay deleted.
 */
export function StandardActivityRolloutSection({
  getAccessToken,
  isFounder,
}: {
  getAccessToken: () => Promise<string | null>;
  isFounder: boolean;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const previewFn = useServerFn(previewStandardDistribution);
  const runFn = useServerFn(runStandardDistribution);
  const syncFn = useServerFn(syncStandardContentNow);

  const [preview, setPreview] = useState<StandardDistributionResult | null>(null);
  const [lastRun, setLastRun] = useState<StandardDistributionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("no-access-token");
      setPreview(await previewFn({ data: { accessToken: token } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [getAccessToken, previewFn]);

  useEffect(() => {
    if (isFounder) void refresh();
  }, [isFounder, refresh]);

  const handleRun = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) throw new Error("no-access-token");
    setError(null);
    // Full reconcile: template + demo master republish AND the insert-only
    // rollout into provisioned families. Pressable even when nothing is pending,
    // because "everything already in sync" is a valid, useful answer.
    const sync = await syncFn({ data: { accessToken: token } });
    const result = await runFn({ data: { accessToken: token, dryRun: false } });
    setLastRun(result);
    const warnings = [...sync.warnings, ...result.warnings];
    if (warnings.length > 0) setError(warnings.join(" | "));
    await refresh();
    if (warnings.length > 0) throw new Error(warnings.join(" | "));
  }, [getAccessToken, refresh, runFn, syncFn]);


  if (!isFounder) {
    return (
      <p className="text-base text-muted-foreground">
        {t("settings:standardRollout.founderOnly")}
      </p>
    );
  }

  const pending = preview?.families.filter((f) => f.inserted > 0) ?? [];

  return (
    <div className="space-y-4">
      <p className="text-base text-slate-700">{t("settings:standardRollout.description")}</p>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-base text-destructive"
        >
          <p className="font-semibold">{t("settings:standardRollout.errorHeader")}</p>
          <p className="mt-1 break-words">{error}</p>
        </div>
      ) : null}

      {loading ? (
        <p className="text-base text-muted-foreground">{t("common:loading", "Lädt…")}</p>
      ) : preview ? (
        <div className="rounded-2xl border border-border glass-slate p-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" aria-hidden />
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("settings:standardRollout.previewHeader")}
            </p>
          </div>
          <p className="mt-2 text-base text-slate-700">
            {t("settings:standardRollout.previewSummary", {
              families: preview.families.length,
              standard: preview.standardKeys,
              missing: preview.totalInserted,
            })}
          </p>
          {preview.skippedUnprovisioned > 0 ? (
            <p className="mt-1 text-base text-muted-foreground">
              {t("settings:standardRollout.skippedEmpty", {
                count: preview.skippedUnprovisioned,
              })}
            </p>
          ) : null}
          {pending.length > 0 ? (
            <ul className="mt-3 space-y-1 text-base">
              {pending.map((family) => (
                <li key={family.familyId} className="flex justify-between gap-3">
                  <span className="truncate text-foreground">
                    {family.familyName ?? family.familyId.slice(0, 8)}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {t("settings:standardRollout.familyCounts", {
                      activities: family.parents,
                      steps: family.steps,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-base text-muted-foreground">
              {t("settings:standardRollout.nothingPending")}
            </p>
          )}
        </div>
      ) : null}

      {lastRun ? (
        <p className="text-base text-slate-700">
          {t("settings:standardRollout.lastRun", { count: lastRun.totalInserted })}
        </p>
      ) : null}

      <AsyncButton
        onClick={handleRun}
        disabled={loading}
        successToast={t("settings:standardRollout.runDone")}
        className="inline-flex h-11 w-full items-center justify-center rounded-full bg-primary px-5 text-base font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        <PackagePlus className="mr-2 h-4 w-4" aria-hidden />
        {t("settings:standardRollout.runButton")}
      </AsyncButton>
    </div>
  );
}
