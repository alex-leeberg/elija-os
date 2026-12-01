/**
 * ImageGenerationDrawer — the shared "Two Paths" image drawer.
 *
 * Path A: generate in-app for a fixed fish price.
 * Path B: copy the full prompt into any external AI tool, or upload an
 *         existing image — free.
 *
 * Deliberately context-free: it knows nothing about symbols or the Science Hub.
 * Callers pass the prompt seed, the assembled prompt and the two actions, so
 * the copied prompt and the generated prompt can never drift.
 */

import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Copy, Check, Upload } from "lucide-react";
import { BearBrandMark } from "@/components/branding/BearBrandMark";

import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { cn } from "@/lib/utils";

export type ImageGenerationAdapter = {
  /** Editable scene / activity description (read-only here). */
  promptSeed: string;
  /** The exact prompt the model receives. */
  combinedPrompt: string;
  /** Price label for Path A, e.g. "1 🐟". */
  priceLabel: string;
  canGenerate: boolean;
  onGenerate: () => Promise<void>;
  onUpload: (file: File) => Promise<void>;
  currentImageUrl?: string | null;
  /**
   * Optional modular prompt controls: an editable per-item SCENE plus a global
   * STYLE selector that opens a nested drawer owned by the caller.
   */
  modular?: {
    scene: string;
    onSceneChange: (next: string) => void;
    themeLabel: string;
    themeDescription?: string;
    themePrompt: string;
    onOpenThemePicker: () => void;
  };
};

export function ImageGenerationDrawer({
  open,
  onOpenChange,
  title,
  adapter,
  elevated = false,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  title?: string;
  adapter: ImageGenerationAdapter;
  /** Stack above a full-screen overlay (e.g. the Science Hub reader). */
  elevated?: boolean;
}) {
  const { t } = useTranslation(["science"]);
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(adapter.combinedPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        className={cn(
          "cms-shell max-h-[92dvh] border-0",
          elevated && "z-[134]",
        )}
        overlayClassName={elevated ? "z-[133]" : undefined}
      >
        <DrawerHeader className="text-left">
          <DrawerTitle className="cms-title">{title ?? t("science:generator.title")}</DrawerTitle>
          <DrawerDescription className="cms-muted">{t("science:generator.sceneLabel")}</DrawerDescription>
        </DrawerHeader>

        <div className="space-y-4 overflow-y-auto px-4 pb-8">
          {adapter.currentImageUrl ? (
            <img
              src={adapter.currentImageUrl}
              alt=""
              className="h-40 w-full rounded-2xl object-cover"
            />
          ) : null}


          {adapter.modular ? (
            <>
              {/* Scene — per-card, editable */}
              <section className="cms-card p-4">
                <h3 className="text-base font-semibold">
                  {t("science:generator.sceneSection")}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("science:generator.sceneSectionBody")}
                </p>
                <div className="mt-3">
                  <TextDrawerField
                    value={adapter.modular.scene}
                    onChange={adapter.modular.onSceneChange}
                    title={t("science:generator.sceneSection")}
                    placeholder={t("science:generator.sceneLabel")}
                    maxLength={2000}
                    elevated={elevated}
                  />
                </div>
              </section>

              {/* Style — global art direction, nested drawer */}
              <section className="cms-card p-4">
                <h3 className="text-base font-semibold">
                  {t("science:generator.styleSection")}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("science:generator.styleSectionBody")}
                </p>
                <button
                  type="button"
                  onClick={adapter.modular.onOpenThemePicker}
                  className="cms-input mt-3 flex w-full items-center gap-3 rounded-3xl p-4 text-left transition hover:opacity-90"
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-base font-semibold">
                      {adapter.modular.themeLabel}
                    </span>
                    <span className="line-clamp-2 text-sm text-muted-foreground">
                      {adapter.modular.themeDescription ?? adapter.modular.themePrompt}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-sm font-semibold text-primary">
                    {t("science:generator.styleChange")}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </section>
            </>
          ) : null}


          {/* Path A — generate in app */}
          <section className="cms-card p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold">{t("science:generator.autoTitle")}</h3>
              <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-sm font-semibold text-primary">
                {adapter.priceLabel}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("science:generator.autoBody")}
            </p>
            <AsyncButton
              className="mt-3 w-full"
              disabled={!adapter.canGenerate}
              loadingText={t("science:generator.generating")}
              successToast={t("science:generator.generated")}
              errorToast={t("science:generator.generateError")}
              onClick={() => adapter.onGenerate()}
            >
              <BearBrandMark size={24} shape="circle" className="mr-2" />
              {t("science:generator.generate")}
            </AsyncButton>
            {!adapter.canGenerate ? (
              <p className="mt-2 text-sm text-destructive">{t("science:generator.missingSeed")}</p>
            ) : null}
          </section>

          {/* Path B — bring your own */}
          <section className="cms-card p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold">{t("science:generator.manualTitle")}</h3>
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-sm font-semibold text-muted-foreground">
                {t("science:generator.free")}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("science:generator.manualBody")}
            </p>

            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("science:generator.combinedLabel")}
            </p>
            <pre className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-2xl bg-background p-3 font-mono text-sm leading-relaxed text-foreground">
              {adapter.combinedPrompt}
            </pre>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Button type="button" className="cms-button" onClick={copyPrompt}>
                {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                {copied ? t("science:generator.copied") : t("science:generator.copy")}
              </Button>
              <Button
                type="button"
                className="cms-button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className={cn("mr-2 h-4 w-4", uploading && "animate-pulse")} />
                {uploading ? t("science:generator.uploading") : t("science:generator.upload")}
              </Button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                setUploading(true);
                try {
                  await adapter.onUpload(file);
                } finally {
                  setUploading(false);
                }
              }}
            />
          </section>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
