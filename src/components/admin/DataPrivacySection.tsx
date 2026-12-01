import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Download, FileArchive, RotateCcw, ShieldAlert, Trash2 } from "lucide-react";

import { isProtectedFamily } from "@elija-os/core/billing/protectedFamilies";
import { AsyncButton } from "@/components/ui/async-button";
import { SmartInput } from "@/components/ui/smart-input";
import {
  cancelFamilyErasureFn,
  exportFamilyDataFn,
  getFamilyErasureStatusFn,
  requestFamilyErasureFn,
} from "@/server/gdpr.functions";
import { fetchPublicCmsPage } from "@/server/cms.functions";
import type { CmsPagePayload } from "@/lib/cms.types";

type ExportResult = Awaited<ReturnType<typeof exportFamilyDataFn>>;
type ErasureResult = Awaited<ReturnType<typeof requestFamilyErasureFn>>;
type ErasureStatus = Awaited<ReturnType<typeof getFamilyErasureStatusFn>>;

/** Whole days left before the purge cron destroys the account for good. */
function daysUntil(iso: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / (24 * 60 * 60 * 1000)));
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * "Data & privacy" — GDPR Art. 15 export + Art. 17 erasure control surface.
 * Both actions are server-gated; the UI only collects intent + confirmation.
 */
export function DataPrivacySection({
  getAccessToken,
  isSuperAdmin,
  isSandbox = false,
}: {
  getAccessToken: () => Promise<string | null>;
  isSuperAdmin: boolean;
  /** Public demo sandbox: synthetic data, so the GDPR export is meaningless. */
  isSandbox?: boolean;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const exportFn = useServerFn(exportFamilyDataFn);
  const eraseFn = useServerFn(requestFamilyErasureFn);
  const cancelFn = useServerFn(cancelFamilyErasureFn);
  const statusFn = useServerFn(getFamilyErasureStatusFn);

  const [result, setResult] = useState<ExportResult | null>(null);
  const [erasure, setErasure] = useState<ErasureResult | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [status, setStatus] = useState<ErasureStatus | null>(null);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);
  const cmsFn = useServerFn(fetchPublicCmsPage);

  // The demo note is CMS-editable so the PO can reword it without a deploy.
  useEffect(() => {
    if (!isSandbox) return;
    let cancelled = false;
    const locale = i18n.language?.startsWith("en") ? "en" : "de";
    cmsFn({ data: { slug: "demo-export-notice", locale } })
      .then((page) => {
        const payload = page as CmsPagePayload | null;
        const text =
          payload?.blocks?.find((b) => b.isActive && b.contentMd)?.contentMd ??
          payload?.heroSubheadline ??
          null;
        if (!cancelled && text) setDemoNotice(text.trim());
      })
      .catch(() => {
        /* Falls back to the bundled translation. */
      });
    return () => {
      cancelled = true;
    };
  }, [cmsFn, isSandbox, i18n.language]);

  // The grace period outlives the session, so the pending state must survive a
  // reload — otherwise the undo is invisible to a user who closed the tab.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await getAccessToken();
      if (!token) return;
      try {
        const next = await statusFn({ data: { accessToken: token } });
        if (!cancelled) setStatus(next);
      } catch {
        /* status is advisory; the erase/undo actions report their own errors */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getAccessToken, statusFn]);

  const handleExport = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) throw new Error("no-access-token");
    const next = await exportFn({ data: { accessToken: token } });
    setResult(next);
  }, [exportFn, getAccessToken]);

  const handleErase = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) throw new Error("no-access-token");
    const next = await eraseFn({ data: { accessToken: token, confirmation } });
    setErasure(next);
    setStatus({
      familyId: next.familyId,
      erasureRequestedAt: next.requestedAt,
      purgeAfter: next.purgeAfter,
      purgedAt: null,
      offboardingReason: "self_service",
    });
    setConfirmation("");
  }, [confirmation, eraseFn, getAccessToken]);

  const handleCancelErasure = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) throw new Error("no-access-token");
    await cancelFn({ data: { accessToken: token } });
    setErasure(null);
    setStatus({
      familyId: "",
      erasureRequestedAt: null,
      purgeAfter: null,
      purgedAt: null,
      offboardingReason: null,
    });
  }, [cancelFn, getAccessToken]);

  const locale = i18n.language || "de-DE";
  const pendingPurgeAt = status?.erasureRequestedAt ? status.purgeAfter : (erasure?.purgeAfter ?? null);

  return (
    <div className="space-y-6">
      {/* ── Art. 15 — Export ─────────────────────────────────────── */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">
          {t("settings:privacy.export.title")}
        </h3>
        <p className="text-sm text-muted-foreground">
          {t("settings:privacy.export.description")}
        </p>

        <AsyncButton
          onClick={handleExport}
          disabled={isSandbox}
          className="inline-flex h-12 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          <FileArchive className="mr-2 h-4 w-4" aria-hidden />
          {t("settings:privacy.export.button")}
        </AsyncButton>

        {isSandbox ? (
          <p className="rounded-2xl border border-dashed border-border glass-slate p-3 text-sm leading-relaxed text-muted-foreground">
            {demoNotice ?? t("settings:privacy.export.demoDisabled")}
          </p>
        ) : null}

        {result ? (
          <div className="space-y-3 rounded-2xl border border-border glass-slate p-4">
            <p className="text-sm font-semibold text-foreground">
              {t("settings:privacy.export.readyTitle")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("settings:privacy.export.readySummary", {
                rows: result.totalRows.toLocaleString(locale),
                tables: result.tables.filter((row) => !row.skipped).length,
                size: formatBytes(result.bytes),
              })}
            </p>
            <a
              href={result.downloadUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 w-full items-center justify-center rounded-full border border-border glass-slate px-5 text-sm font-semibold text-foreground transition-colors hover:bg-accent"
            >
              <Download className="mr-2 h-4 w-4" aria-hidden />
              {result.fileName}
            </a>
            <p className="text-sm text-muted-foreground">
              {t("settings:privacy.export.expiry", {
                date: new Date(result.expiresAt).toLocaleDateString(locale),
              })}
            </p>
          </div>
        ) : null}
      </section>

      {/* ── Art. 17 — Erasure ────────────────────────────────────── */}
      <section className="space-y-3 border-t border-border pt-6">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-destructive">
          <ShieldAlert className="h-4 w-4" aria-hidden />
          {t("settings:privacy.erase.title")}
        </h3>
        <p className="text-sm text-muted-foreground">
          {t("settings:privacy.erase.description")}
        </p>

        {isProtectedFamily(status?.familyId) ? (
          <div className="space-y-1 rounded-2xl border border-border glass-slate p-4">
            <p className="text-sm font-semibold text-slate-800">
              {t("settings:privacy.erase.protectedTitle")}
            </p>
            <p className="text-sm text-slate-700">{t("settings:privacy.erase.protectedBody")}</p>
          </div>
        ) : !isSuperAdmin ? (
          <p className="text-sm text-muted-foreground">
            {t("settings:privacy.erase.superAdminOnly")}
          </p>
        ) : pendingPurgeAt ? (
          <div className="space-y-3 rounded-2xl border border-destructive/40 bg-destructive/5 p-4">
            <p className="text-sm font-semibold text-destructive">
              {t("settings:privacy.erase.pendingTitle")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("settings:privacy.erase.pendingSummary", {
                date: new Date(pendingPurgeAt).toLocaleDateString(locale),
                days: daysUntil(pendingPurgeAt),
              })}
            </p>
            {erasure ? (
              <p className="text-sm text-muted-foreground">
                {t("settings:privacy.erase.doneSummary", {
                  rows: erasure.rowsSoftDeleted.toLocaleString(locale),
                  date: new Date(erasure.purgeAfter).toLocaleDateString(locale),
                })}
              </p>
            ) : null}
            <AsyncButton
              onClick={handleCancelErasure}
              className="inline-flex h-12 w-full items-center justify-center rounded-full border border-border glass-slate px-6 text-sm font-semibold text-foreground transition-colors hover:bg-accent disabled:opacity-50"
            >
              <RotateCcw className="mr-2 h-4 w-4" aria-hidden />
              {t("settings:privacy.erase.cancelButton")}
            </AsyncButton>
          </div>
        ) : (
          <>
            <label
              className="block text-sm font-medium text-muted-foreground"
              htmlFor="gdpr-erase-confirm"
            >
              {t("settings:privacy.erase.confirmLabel")}
            </label>
            <SmartInput
              id="gdpr-erase-confirm"
              value={confirmation}
              onChange={setConfirmation}
              placeholder="DELETE"
              autoComplete="off"
              autoCapitalize="characters"
              title={t("settings:privacy.erase.confirmLabel")}
              className="h-12 rounded-2xl"
            />
            <AsyncButton
              onClick={handleErase}
              disabled={confirmation.trim().toUpperCase() !== "DELETE"}
              className="inline-flex h-12 w-full items-center justify-center rounded-full bg-destructive px-6 text-sm font-semibold text-destructive-foreground transition-colors hover:bg-destructive/90 disabled:opacity-50"
            >
              <Trash2 className="mr-2 h-4 w-4" aria-hidden />
              {t("settings:privacy.erase.button")}
            </AsyncButton>
          </>
        )}
      </section>
    </div>
  );
}
