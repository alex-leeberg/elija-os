import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardCopy, Download, History, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";
import { AsyncButton } from "@/components/ui/async-button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { TextDrawerField } from "@/components/ui/text-drawer-field";

import { announceCmsPublicContentUpdated } from "@/lib/cms/cmsContentEvents";
import {
  exportFeaturePageFn,
  importFeaturePageFn,
  listFeaturePageRevisionsFn,
  previewFeaturePageImportFn,
  restoreFeaturePageRevisionFn,
} from "@/server/features.functions";
import { FeaturePageDocumentSchema } from "@elija-os/core/features/featurePageDocument";

function repairJsonText(value: string) {
  return value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").replace(/,\s*([}\]])/g, "$1");
}

export function FeaturePageExchange({ getAccessToken }: { getAccessToken: () => Promise<string | null> }) {
  const { t } = useTranslation("settings");
  const exportFn = useServerFn(exportFeaturePageFn);
  const previewFn = useServerFn(previewFeaturePageImportFn);
  const importFn = useServerFn(importFeaturePageFn);
  const revisionsFn = useServerFn(listFeaturePageRevisionsFn);
  const restoreFn = useServerFn(restoreFeaturePageRevisionFn);
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [json, setJson] = useState("");
  const [diff, setDiff] = useState<{ heroChanges: number; sectionChanges: number; featureChanges: number; captionChanges: number; totalChanges: number } | null>(null);
  const [revisions, setRevisions] = useState<Array<{ id: string; source: string; createdAt: string }>>([]);

  async function token() {
    const accessToken = await getAccessToken();
    if (!accessToken) throw new Error("founder-required");
    return accessToken;
  }
  async function load() {
    const accessToken = await token();
    const [document, history] = await Promise.all([
      exportFn({ data: { accessToken } }),
      revisionsFn({ data: { accessToken } }),
    ]);
    setJson(JSON.stringify(document, null, 2));
    setRevisions(history);
    setDiff(null);
  }
  async function fetchOnlineDocument() {
    const accessToken = await token();
    return FeaturePageDocumentSchema.parse(await exportFn({ data: { accessToken } }));
  }
  async function copyOnlineDocument() {
    const document = await fetchOnlineDocument();
    await navigator.clipboard.writeText(JSON.stringify(document, null, 2));
  }
  async function downloadOnlineDocument() {
    const document = await fetchOnlineDocument();
    const blob = new Blob([JSON.stringify(document, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = `elija-features-${document.contentVersion.replace(/[:.]/g, "-")}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }
  useEffect(() => { if (open) void load(); }, [open]);

  /**
   * Server-side refusals are rewritten into a sentence a founder can act on:
   * either the document no longer matches the live state, or it changed a photo
   * or study reference it is not allowed to touch.
   */
  function friendlyError(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("feature-page-stale-document")) return new Error(t("cms.exchange.errors.stale"));
    if (message.includes("feature-page-structure-changed") || message.includes("feature-card-reference-changed")) {
      return new Error(t("cms.exchange.errors.structure"));
    }
    if (message.includes("feature-card-archived")) return new Error(t("cms.exchange.errors.archived"));
    if (message.includes("feature-media-path-missing") || message.includes("feature-media-page-missing")) {
      return new Error(t("cms.exchange.errors.media"));
    }
    if (message.includes("hub-intro-page-missing") || message.includes("hub-intro-block-missing")) {
      return new Error(t("cms.exchange.errors.intro"));
    }
    const tone = /feature-page-tone-violation:([^:]+):([^"\\]+)/.exec(message);
    if (tone) return new Error(t("cms.exchange.errors.tone", { where: tone[1], word: tone[2] }));
    return error instanceof Error ? error : new Error(message);
  }

  async function parseAndPreview() {
    const document = FeaturePageDocumentSchema.parse(JSON.parse(repairJsonText(json)));
    const accessToken = await token();
    try {
      const next = await previewFn({ data: { accessToken, document } });
      setDiff(next);
    } catch (error) {
      setDiff(null);
      throw friendlyError(error);
    }
    return document;
  }


  return (
    <>
      <GlassPanel className="p-4" tone="slate">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold text-slate-900">{t("cms.exchange.title")}</p>
            <p className="text-sm text-slate-700">{t("cms.exchange.hint")}</p>
          </div>
          <AsyncButton variant="outline" onClick={() => setOpen(true)}><Upload className="size-4" />{t("cms.exchange.open")}</AsyncButton>
        </div>
      </GlassPanel>
      <AdminConfigDrawer nested open={open} onOpenChange={setOpen} tone="deep" title={t("cms.exchange.title")} description={t("cms.exchange.hint")} contentClassName="z-[194]" overlayClassName="z-[193]">
        <div className="space-y-4 p-4">
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(event) => {
            const file = event.target.files?.[0]; event.target.value = "";
            if (file) void file.text().then((text) => { setJson(text); setDiff(null); });
          }} />
          <div className="grid grid-cols-2 gap-2">
            <AsyncButton
              onClick={copyOnlineDocument}
              loadingText={t("cms.exchange.copyingOnline")}
              successToast={t("cms.exchange.copiedOnline")}
              className="col-span-2 min-h-11 bg-features-stage-light text-features-stage-ink hover:bg-features-stage-light/90"
            >
              <ClipboardCopy className="size-4" />{t("cms.exchange.copyOnline")}
            </AsyncButton>
            <AsyncButton
              variant="outline"
              onClick={() => fileRef.current?.click()}
              className="min-h-11 border-features-article-border bg-features-stage-mid text-features-article-foreground hover:bg-features-stage-accent hover:text-features-stage-ink"
            >
              <Upload className="size-4" />{t("cms.exchange.file")}
            </AsyncButton>
            <AsyncButton
              variant="outline"
              onClick={downloadOnlineDocument}
              className="min-h-11 border-features-article-border bg-features-stage-mid text-features-article-foreground hover:bg-features-stage-accent hover:text-features-stage-ink"
            >
              <Download className="size-4" />{t("cms.exchange.exportOnline")}
            </AsyncButton>
          </div>
          <div className="[&_label]:text-features-article-foreground">
            <TextDrawerField
              label={t("cms.exchange.importJson")}
              value={json}
              onChange={(next) => { setJson(next); setDiff(null); }}
              className="min-h-52 border-features-article-border bg-features-stage-light font-mono text-sm leading-relaxed text-features-stage-ink"
              triggerClassName="border-features-article-border bg-features-stage-light text-features-stage-ink"
              elevated
            />
          </div>
          {diff ? <GlassPanel tone="slate" className="p-4 text-sm text-slate-800">
            <p className="font-semibold text-slate-950">{t("cms.exchange.diff", { count: diff.totalChanges })}</p>
            <p>{t("cms.exchange.diffDetail", diff)}</p>
          </GlassPanel> : null}
          <div className="grid grid-cols-2 gap-2">
            <AsyncButton variant="outline" className="min-h-11 border-features-article-border bg-features-stage-mid text-features-article-foreground hover:bg-features-stage-accent hover:text-features-stage-ink" onClick={parseAndPreview}>{t("cms.exchange.preview")}</AsyncButton>
            <AsyncButton disabled={!diff || diff.totalChanges === 0} onClick={async () => {
              const document = await parseAndPreview();
              const accessToken = await token();
              try {
                await importFn({ data: { accessToken, document } });
              } catch (error) {
                await load();
                throw friendlyError(error);
              }
              announceCmsPublicContentUpdated();
              await load();
            }}>{t("cms.exchange.import")}</AsyncButton>

          </div>
          <GlassPanel tone="slate" className="space-y-3 p-4">
            <p className="flex items-center gap-2 font-semibold text-slate-950"><History className="size-4" />{t("cms.history.title")}</p>
            {revisions.length === 0 ? <p className="text-sm text-slate-700">{t("cms.history.empty")}</p> : revisions.map((revision) => (
              <div key={revision.id} className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
                <p className="text-sm text-slate-800">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(revision.createdAt))}</p>
                <AsyncButton size="sm" variant="outline" onClick={async () => {
                  const accessToken = await token();
                  await restoreFn({ data: { accessToken, revisionId: revision.id } });
                  announceCmsPublicContentUpdated();
                  await load();
                }}>{t("cms.history.restore")}</AsyncButton>
              </div>
            ))}
          </GlassPanel>
        </div>
      </AdminConfigDrawer>
    </>
  );
}
