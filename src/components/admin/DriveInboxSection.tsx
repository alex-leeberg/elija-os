/**
 * Phase 8.5 — Google Drive Inbox configuration (Bear OCR pipeline).
 */
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Loader2, RefreshCw } from "lucide-react";

import {
  getFamilySettings,
  saveFamilyDriveSettings,
  saveFamilyBackfillThreshold,
} from "@/server/familySettings.functions";
import { triggerDrivePollNowFn } from "@/server/ocr.functions";
import { getDriveInbox30dStatsFn } from "@/server/driveInboxStats.functions";
import { retryFailedDriveMovesFn } from "@/server/driveRetryMoves.functions";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { AsyncButton } from "@/components/ui/async-button";
import { DriveRecoveryScanDrawer } from "@/components/admin/DriveRecoveryScanDrawer";
import { supabase } from "@/integrations/supabase/client";
import { getElijaDeviceSession } from "@/lib/elijaSession";

type Stats30d = {
  totalDocs: number;
  backfilledDocs: number;
  observationsCreated: number;
  moveFailedCount: number;
  scopeBlockedCount: number;
};

type Props = {
  getAccessToken: () => Promise<string>;
  isAdmin: boolean;
};

export function DriveInboxSection({ getAccessToken, isAdmin }: Props) {
  const { t } = useTranslation(["settings"]);
  const loadSettings = useServerFn(getFamilySettings);
  const saveSettings = useServerFn(saveFamilyDriveSettings);
  const saveThreshold = useServerFn(saveFamilyBackfillThreshold);
  const triggerPoll = useServerFn(triggerDrivePollNowFn);
  const loadStats = useServerFn(getDriveInbox30dStatsFn);
  const retryMoves = useServerFn(retryFailedDriveMovesFn);

  const [inbox, setInbox] = useState("");
  const [processed, setProcessed] = useState("");
  const [backfillMonths, setBackfillMonths] = useState<number>(6);
  const [stats, setStats] = useState<Stats30d | null>(null);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">(
    "loading",
  );
  const [message, setMessage] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  async function syncNow() {
    setSyncing(true);
    setSyncResult(null);
    try {
      const token = await getAccessToken();
      const summary = await triggerPoll({ data: { accessToken: token } });
      setSyncResult(
        t("settings:drive.syncResult", {
          processed: summary.processed,
          skipped: summary.skipped,
          failed: summary.failed,
        }),
      );
    } catch (err) {
      setSyncResult(
        t("settings:drive.syncError", { message: err instanceof Error ? err.message : "unknown" }),
      );
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const token = await getAccessToken();
        const [data, statsData] = await Promise.all([
          loadSettings({ data: { accessToken: token } }),
          loadStats({ data: { accessToken: token } }).catch(() => null),
        ]);
        if (!alive) return;
        setInbox(data.driveInboxFolderId ?? "");
        setProcessed(data.driveProcessedFolderId ?? "");
        setBackfillMonths(data.backfillThresholdMonths ?? 6);
        if (statsData) setStats(statsData);
        setStatus("idle");
      } catch {
        if (alive) setStatus("error");
      }
    }
    void load();

    // Polish sweep — realtime: pick up family_settings changes (e.g. another
    // admin tab flipping the backfill threshold) without requiring a refresh.
    const familyId = (() => {
      try { return getElijaDeviceSession()?.familyId ?? null; } catch { return null; }
    })();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    if (familyId) {
      channel = supabase
        .channel(`family-settings:${familyId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "family_settings",
            filter: `family_id=eq.${familyId}`,
          },
          () => { if (alive) void load(); },
        )
        .subscribe();
    }
    return () => {
      alive = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [getAccessToken, loadSettings, loadStats]);

  async function save() {
    setStatus("saving");
    setMessage("");
    try {
      const token = await getAccessToken();
      const data = await saveSettings({
        data: {
          accessToken: token,
          driveInboxFolderId: inbox.trim() || null,
          driveProcessedFolderId: processed.trim() || null,
        },
      });
      setInbox(data.driveInboxFolderId ?? "");
      setProcessed(data.driveProcessedFolderId ?? "");
      setMessage(t("settings:drive.saved"));
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 1500);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessage(
        msg.includes("admin-role-required")
          ? t("settings:drive.adminOnly")
          : t("settings:drive.saveFailed"),
      );
      setStatus("error");
    }
  }

  return (
    <div className="text-slate-800">
      <div className="flex flex-col gap-2">
        <h3 className="text-xl font-semibold tracking-normal text-slate-900">{t("settings:drive.title")}</h3>
        <p className="max-w-xl text-base leading-relaxed text-slate-700">{t("settings:drive.description")}</p>
      </div>
      <ol className="mt-4 space-y-2">
        {[1, 2, 3].map((n) => (
          <li key={n} className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n}</span>
            <p className="text-base leading-relaxed text-slate-800">{t(`settings:drive.howStep${n}` as const)}</p>
          </li>
        ))}
      </ol>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm font-semibold text-slate-700">
          {t("settings:drive.inboxLabel")}
          <input
            type="text"
            value={inbox}
            disabled={!isAdmin || status === "loading"}
            onChange={(event) => setInbox(event.target.value)}
            placeholder="1AbCdEf...inbox"
            className="h-12 rounded-2xl border border-border bg-background px-4 font-mono text-sm text-foreground outline-none focus:border-primary disabled:opacity-50"
          />
        </label>
        <label className="flex flex-col gap-2 text-sm font-semibold text-slate-700">
          {t("settings:drive.processedLabel")}
          <input
            type="text"
            value={processed}
            disabled={!isAdmin || status === "loading"}
            onChange={(event) => setProcessed(event.target.value)}
            placeholder="1XyZ...processed"
            className="h-12 rounded-2xl border border-border bg-background px-4 font-mono text-sm text-foreground outline-none focus:border-primary disabled:opacity-50"
          />
        </label>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={!isAdmin || status === "saving" || status === "loading"}
          className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {t("settings:drive.save")}
        </button>
        {message ? (
          <p
            className={`text-sm ${
              status === "error" ? "text-destructive" : "text-muted-foreground"
            }`}
          >
            {message}
          </p>
        ) : null}
      </div>

      {!isAdmin ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("settings:drive.adminNote")}</p>
      ) : null}

      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-border bg-background/50 p-4">
        <div>
          <p className="text-sm font-semibold text-foreground">
            {t("settings:drive.backfillThresholdLabel")}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("settings:drive.backfillThresholdDescription")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <NumberDrawerField
            variant="integer"
            value={backfillMonths}
            onChange={(v) =>
              setBackfillMonths(typeof v === "number" ? v : 6)
            }
            min={0}
            max={240}
            step={1}
            unit={t("settings:drive.backfillThresholdUnit")}
            label={t("settings:drive.backfillThresholdLabel")}
            clearable={false}
            disabled={!isAdmin || status === "loading"}
          />
          <AsyncButton
            size="sm"
            disabled={!isAdmin || status === "loading"}
            onClick={async () => {
              const token = await getAccessToken();
              await saveThreshold({
                data: { accessToken: token, months: backfillMonths },
              });
            }}
            successToast={t("settings:drive.backfillThresholdSaved")}
            errorToast={t("settings:drive.saveFailed")}
          >
            {t("settings:drive.backfillThresholdSave")}
          </AsyncButton>
        </div>
      </div>


      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-border bg-background/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-foreground">{t("settings:drive.sync")}</p>
            <p className="text-sm text-muted-foreground">{t("settings:drive.syncInterval")}</p>
          </div>
          <button
            type="button"
            onClick={syncNow}
            disabled={!isAdmin || syncing}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-secondary px-4 text-sm font-semibold text-secondary-foreground transition-colors hover:bg-secondary/80 disabled:opacity-50"
          >
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {syncing ? t("settings:drive.syncing") : t("settings:drive.syncNow")}
          </button>
        </div>
        {syncResult ? (
          <p className="text-sm text-muted-foreground">{syncResult}</p>
        ) : null}
      </div>

      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-border bg-background/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-foreground">
              {t("settings:drive.recoveryScanSectionTitle")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("settings:drive.recoveryScanSectionDescription")}
            </p>
          </div>
          <DriveRecoveryScanDrawer
            getAccessToken={getAccessToken}
            disabled={!isAdmin || status === "loading"}
          />
        </div>
      </div>

      {stats ? (
        <div className="mt-6 flex flex-col gap-2 rounded-2xl border border-border bg-background/50 p-4">
          <p className="text-sm font-semibold text-foreground">
            {t("settings:drive.stats30dTitle")}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("settings:drive.stats30dBody", {
              totalDocs: stats.totalDocs,
              backfilledDocs: stats.backfilledDocs,
              observationsCreated: stats.observationsCreated,
            })}
          </p>
          {stats.scopeBlockedCount > 0 ? (
            <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-semibold">
                {t("settings:drive.scopeBlockedTitle", {
                  count: stats.scopeBlockedCount,
                })}
              </p>
              <p className="mt-1">
                {t("settings:drive.scopeBlockedBody")}
              </p>
            </div>
          ) : stats.moveFailedCount > 0 ? (
            <p className="text-sm text-amber-700">
              {t("settings:drive.moveFailedBody", { count: stats.moveFailedCount })}
            </p>
          ) : null}
          {stats.moveFailedCount > 0 ? (
            <div className="mt-2">
              <AsyncButton
                size="sm"
                disabled={!isAdmin}
                onClick={async () => {
                  const token = await getAccessToken();
                  const r = await retryMoves({ data: { accessToken: token } });
                  // Refresh stats so the amber banner reflects the new state.
                  try {
                    const fresh = await loadStats({ data: { accessToken: token } });
                    setStats(fresh);
                  } catch {
                    /* ignore — banner stays until next reload */
                  }
                  if (r.succeeded === 0 && r.stillFailing > 0) {
                    throw new Error(t("settings:drive.retryFailedMovesNoneMoved"));
                  }
                  if (r.stillFailing > 0) {
                    // Surface mixed-success as a toast via successToast template.
                    return t("settings:drive.retryFailedMovesSomeStuck", {
                      succeeded: r.succeeded,
                      stillFailing: r.stillFailing,
                    });
                  }
                }}
                successToast={t("settings:drive.retryFailedMovesSuccess", {
                  succeeded: 0,
                  attempted: 0,
                })}
                errorToast={t("settings:drive.retryFailedMovesError")}
              >
                {t("settings:drive.retryFailedMovesCta")}
              </AsyncButton>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
