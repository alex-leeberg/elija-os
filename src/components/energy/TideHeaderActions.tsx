import { Copy, FileDown, Share2, TextSelect } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import i18n from "@/i18n";
import { downloadTidePdf, preloadTidePdf } from "@/lib/exports/tidePdf";
import { hasCompleteTideStudies } from "@/lib/energy/tideDocument";
import { tideArticleText, tideShareUrl, type TideLocale } from "@/lib/energy/tideSharing";
import { fetchScienceHubFn } from "@/server/science.functions";
import type { ScienceStudyPayload } from "@/server/science.server";

export function TideHeaderActions({ locale, studies }: { locale: TideLocale; studies: ScienceStudyPayload[] }) {
  const t = i18n.getFixedT(locale, "planner");
  const title = t("tidePage.title");
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  const fallbackRef = useRef<HTMLPreElement>(null);
  const loadScience = useServerFn(fetchScienceHubFn);

  useEffect(() => {
    const preload = () => preloadTidePdf();
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(preload, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(preload, 800);
    return () => clearTimeout(id);
  }, []);

  const writeClipboard = async (text: string) => {
    if (!navigator.clipboard?.writeText) throw new Error("clipboard-unavailable");
    await navigator.clipboard.writeText(text);
  };

  const readArticleText = () => {
    const article = document.querySelector<HTMLElement>("[data-tide-article]");
    if (!article) throw new Error("tide-article-empty");
    const text = tideArticleText(article);
    if (!text) throw new Error("tide-article-empty");
    return text;
  };

  const copyText = async () => {
    const text = readArticleText();
    try {
      await writeClipboard(text);
    } catch {
      setFallbackText(text);
    }
  };

  const share = async () => {
    const url = tideShareUrl(locale);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await writeClipboard(url);
      toast.success(t("tidePage.actions.linkCopied"));
    } catch {
      setFallbackText(url);
    }
  };

  const createPdf = async () => {
    if (hasCompleteTideStudies(studies)) return downloadTidePdf(locale, studies);
    const result = await loadScience({ data: { locale, accessToken: null } });
    if (!hasCompleteTideStudies(result.studies)) throw new Error("tide-pdf-studies-incomplete");
    return downloadTidePdf(locale, result.studies as ScienceStudyPayload[]);
  };

  const actions = [
    {
      key: "print",
      label: t("tidePage.actions.print"),
      icon: <FileDown className="h-5 w-5" aria-hidden="true" />,
      node: (
        <AsyncButton
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("tidePage.actions.print")}
          loadingAriaLabel={t("tidePage.actions.pdfCreating")}
          onClick={createPdf}
          loadingText={<span className="sr-only">{t("tidePage.actions.pdfCreating")}</span>}
          errorToast={t("tidePage.actions.pdfFailed")}
          className="tide-actions-segment h-11 w-11 shrink-0 rounded-l-full text-tide-header-ink hover:text-tide-header-ink"
        >
          <FileDown className="h-5 w-5" aria-hidden="true" />
        </AsyncButton>
      ),
    },
    {
      key: "share",
      label: t("tidePage.actions.share"),
      icon: <Share2 className="h-5 w-5" aria-hidden="true" />,
      node: (
        <AsyncButton
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("tidePage.actions.share")}
          onClick={share}
          errorToast={t("tidePage.actions.shareFailed")}
          preserveChildrenWhilePending
          className="tide-actions-segment h-11 w-11 shrink-0 text-tide-header-ink hover:text-tide-header-ink"
        >
          <Share2 className="h-5 w-5" aria-hidden="true" />
        </AsyncButton>
      ),
    },
    {
      key: "copy",
      label: t("tidePage.actions.copy"),
      icon: <Copy className="h-5 w-5" aria-hidden="true" />,
      node: (
        <AsyncButton
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("tidePage.actions.copy")}
          onClick={copyText}
          successToast={t("tidePage.actions.copied")}
          errorToast={t("tidePage.actions.copyFailed")}
          preserveChildrenWhilePending
          className="tide-actions-segment h-11 w-11 shrink-0 rounded-r-full text-tide-header-ink hover:text-tide-header-ink"
        >
          <Copy className="h-5 w-5" aria-hidden="true" />
        </AsyncButton>
      ),
    },
  ];

  return (
    <>
      <TooltipProvider delayDuration={250}>
        <div className="tide-header-actions flex shrink-0 items-center gap-2 max-[390px]:gap-1" data-tide-controls>
          <div className="tide-actions-pill flex h-11 items-center rounded-full">
            {actions.map((action, index) => (
              <Fragment key={action.key}>
                {index > 0 && <span aria-hidden="true" className="tide-actions-divider h-5 w-px shrink-0" />}
                <Tooltip>
                  <TooltipTrigger asChild>{action.node}</TooltipTrigger>
                  <TooltipContent side="bottom">{action.label}</TooltipContent>
                </Tooltip>
              </Fragment>
            ))}
          </div>
        </div>
      </TooltipProvider>
      <Drawer open={fallbackText !== null} onOpenChange={(open) => !open && setFallbackText(null)}>
        <DrawerContent className="z-[190] max-h-[88dvh] bg-tide-paper text-tide-ink" overlayClassName="z-[189]">
          <DrawerHeader className="text-left">
            <DrawerTitle className="text-tide-ink">{t("tidePage.actions.manualTitle")}</DrawerTitle>
            <DrawerDescription className="text-tide-paper-muted">{t("tidePage.actions.manualBody")}</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-3 overflow-y-auto px-4 pb-8">
            <Button type="button" variant="outline" className="min-h-11 text-tide-ink" onClick={() => {
              const selection = window.getSelection();
              const range = document.createRange();
              const node = fallbackRef.current;
              if (!selection || !node) return;
              range.selectNodeContents(node);
              selection.removeAllRanges();
              selection.addRange(range);
            }}><TextSelect aria-hidden="true" />{t("tidePage.actions.selectAll")}</Button>
            <pre ref={fallbackRef} className="max-h-[58dvh] whitespace-pre-wrap overflow-auto rounded-md border border-tide-paper-line bg-tide-paper-raised p-4 font-feature-body text-base leading-relaxed text-tide-ink">{fallbackText}</pre>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}