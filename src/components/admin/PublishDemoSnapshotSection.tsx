import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Download, ShieldCheck } from "lucide-react";

import { AsyncButton } from "@/components/ui/async-button";
import type { SnapshotPreview } from "@elija-os/core/snapshot/export";

import {
  exportPublicDemoSnapshot,
  getPublicDemoSnapshotPreview,
} from "@/server/snapshotPublish.functions";

/**
 * "Publish public demo" — private-tenant control surface for the
 * Snapshot Push pipeline. Shows a preview (row counts + PII findings)
 * and downloads the scrubbed bundle as JSON.
 */
export function PublishDemoSnapshotSection({
  getAccessToken,
  isSuperAdmin,
}: {
  getAccessToken: () => Promise<string | null>;
  isSuperAdmin: boolean;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const previewFn = useServerFn(getPublicDemoSnapshotPreview);
  const exportFn = useServerFn(exportPublicDemoSnapshot);

  const [preview, setPreview] = useState<SnapshotPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("no-access-token");
      const next = await previewFn({ data: { accessToken: token } });
      setPreview(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [getAccessToken, previewFn]);

  useEffect(() => {
    if (isSuperAdmin) void refresh();
  }, [isSuperAdmin, refresh]);

  const handleExport = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) throw new Error("no-access-token");
    const { bundle } = await exportFn({ data: { accessToken: token } });
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `elija-demo-snapshot-${bundle.generatedAt.slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [exportFn, getAccessToken]);

  if (!isSuperAdmin) {
    return (
      <p className="text-sm text-muted-foreground">
        {t("settings:publicDemo.superAdminOnly")}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t("settings:publicDemo.description")}
      </p>

      {loading ? (
        <p className="text-sm text-muted-foreground">{t("common:loading", "Lädt…")}</p>
      ) : error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : preview ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("settings:publicDemo.tablesHeader")}
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {Object.entries(preview.tables).map(([table, { rowCount }]) => (
                <li key={table} className="flex justify-between">
                  <span className="text-foreground">{table}</span>
                  <span className="tabular-nums text-muted-foreground">{rowCount}</span>
                </li>
              ))}
              <li className="mt-2 flex justify-between border-t border-border/60 pt-2 font-medium">
                <span>{t("settings:publicDemo.totalRows")}</span>
                <span className="tabular-nums">{preview.totalRows}</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden />
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("settings:publicDemo.piiHeader")}
              </p>
            </div>
            <p className="mt-2 text-sm">
              {t("settings:publicDemo.piiSummary", {
                total: preview.piiFindings.total,
                names: preview.piiFindings.byKind.name,
                emails: preview.piiFindings.byKind.email,
                phones: preview.piiFindings.byKind.phone,
              })}
            </p>
            {preview.piiFindings.samples.length > 0 ? (
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {preview.piiFindings.samples.map((s, i) => (
                  <li key={i}>
                    <span className="font-mono">{s.table}.{s.column}</span>{" "}
                    — {s.finding.kind}: <span className="italic">{s.finding.value}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}

      <AsyncButton
        onClick={handleExport}
        className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        <Download className="mr-2 h-4 w-4" aria-hidden />
        {t("settings:publicDemo.exportButton")}
      </AsyncButton>
    </div>
  );
}
