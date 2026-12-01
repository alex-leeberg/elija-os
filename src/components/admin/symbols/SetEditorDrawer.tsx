/**
 * SetEditorDrawer.tsx — the ONLY place a symbol set is edited.
 *
 * App Store layout: a tier-tinted header (Official blue and glossy, Community
 * green, Private quiet slate), a swipeable screenshot carousel with activity
 * names, then one prominent CTA. Details and sharing sit below, with the long
 * style prompt tucked into a collapsed accordion so nothing shouts.
 *
 * Owned sets: name, description, style prompt, publish/unpublish, activate,
 * delete (private only). Foreign sets: read-only detail, "browse all symbols",
 * "Activate (installs an editable copy)" and "Report". Every action lives in
 * this bottom drawer — no pop-ups.
 */

import { BadgeCheck, CheckCircle2, Globe2, ImageIcon, LayoutGrid } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { StoreSet } from "./SetCard";
import { SymbolPreviewCarousel, type PreviewTile } from "./SymbolPreviewCarousel";
import { Pill } from "./ui/Pill";
import { TierSurface, tierSurface } from "./ui/TierSurface";
import { ProvenanceBadge } from "./ui/ProvenanceBadge";
import { VisibilityBadge } from "./ui/VisibilityBadge";
import { groupWithheldReasons } from "@elija-os/core/symbols/matrixTriage";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { AsyncButton } from "@/components/ui/async-button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { cn } from "@/lib/utils";
import { SmartInput } from "@/components/ui/smart-input";

export type PublishPreview = {
  canPublish: boolean;
  reason: string | null;
  shareableCount: number;
  personalPhotoCount: number;
  withheld: Array<{
    conceptKey: string;
    label: string;
    reason: "not-canonical" | "personal-photo" | "retired";
  }>;
};

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2 rounded-3xl bg-muted/40 p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{title}</p>
      {children}
    </div>
  );
}

export function SetEditorDrawer({
  set,
  open,
  onOpenChange,
  totalConcepts,
  canActivate,
  previewTiles,
  previewLoading = false,
  matrixSlot,
  browseSlot,
  onOpenBrowse,
  onSave,
  onActivate,
  onOpenMatrix,
  onOpenMatrixFiltered,
  onPublish,
  onUnpublish,
  onDelete,
  onInstall,
  onReport,
  loadPublishPreview,
  isFounder = false,
  onSetOfficial,
  onProposeConcept,
}: {
  set: StoreSet | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  totalConcepts: number;
  canActivate: boolean;
  /** Tiles for the App-Store style rail; the route passes what it already has. */
  previewTiles?: PreviewTile[];
  /** Live artwork for this set is still loading. */
  previewLoading?: boolean;
  /** Nested matrix drawer, rendered inside this drawer so Vaul can stack it. */
  matrixSlot?: ReactNode;
  /** Nested read-only browse drawer for foreign sets. */
  browseSlot?: ReactNode;
  onOpenBrowse?: () => void;
  onSave: (input: {
    name: string;
    description: string;
    licenseNotes: string;
    designPrompt: string;
    designType: "vector" | "photo";
    hardConstraints: string;
  }) => Promise<void>;

  onActivate: () => Promise<void>;
  onOpenMatrix: () => void;
  /** Jump straight into the matrix pre-filtered to the blocking cause. */
  onOpenMatrixFiltered?: (filter: "photo" | "custom") => void;
  onPublish: () => Promise<void>;
  onUnpublish: () => Promise<void>;
  onDelete: () => Promise<void>;
  onInstall: () => Promise<void>;
  onReport: () => void;
  loadPublishPreview: () => Promise<PublishPreview>;
  isFounder?: boolean;
  onSetOfficial?: (official: boolean) => Promise<void>;
  onProposeConcept?: (item: { conceptKey: string; label: string }) => Promise<void>;
}) {
  const { t } = useTranslation(["symbols", "common"]);
  const [form, setForm] = useState({
    name: "",
    description: "",
    licenseNotes: "",
    designPrompt: "",
    designType: "vector" as "vector" | "photo",
    hardConstraints: "",
  });
  const [preview, setPreview] = useState<PublishPreview | null>(null);

  useEffect(() => {
    if (!set) return;
    setForm({
      name: set.name,
      description: set.description ?? "",
      licenseNotes: "",
      designPrompt: set.designPrompt ?? "",
      designType: set.designType === "photo" ? "photo" : "vector",
      hardConstraints: set.hardConstraints ?? "",
    });
    setPreview(null);
  }, [set?.id, open]);

  useEffect(() => {
    if (!open || !set?.ownedByMe || set.visibility !== "private") return;
    let alive = true;
    loadPublishPreview()
      .then((result) => {
        if (alive) setPreview(result);
      })
      .catch(() => {
        if (alive) setPreview(null);
      });
    return () => {
      alive = false;
    };
  }, [open, set?.id]);

  if (!set) return null;
  const owned = set.ownedByMe;
  const tiles = previewTiles?.length ? previewTiles : set.previewAssets;
  const matrixCount = owned && totalConcepts > 0 ? totalConcepts : set.coverageCount;
  const tier = tierSurface(set.visibility);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92dvh] border-0 bg-card text-card-foreground">
        <DrawerHeader className="px-4 pb-3 text-left">
          {/* Tier-tinted "app header": origin is legible before reading a word. */}
          <TierSurface tier={set.visibility} className="p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <DrawerTitle className="truncate text-[22px] font-bold tracking-tight">
                {set.name}
              </DrawerTitle>
              <div className="mt-1 flex shrink-0 flex-col items-end gap-1">
                <VisibilityBadge visibility={set.visibility} />
                <ProvenanceBadge originVisibility={set.originVisibility} />
              </div>
            </div>
            <DrawerDescription className="sr-only">
              {t("symbols:store.preview.title")}
            </DrawerDescription>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Pill tone="neutral" size="sm" className={cn(tier.inset, tier.muted)}>
                {set.coverageCount}
                {owned && totalConcepts > 0 ? `/${totalConcepts}` : ""} {t("symbols:store.mapped")}
              </Pill>
              {set.isActive ? (
                <Pill tone="primary" size="sm" active>
                  {t("symbols:store.active")}
                </Pill>
              ) : null}
              {set.contentType === "personal_photo" ? (
                <Pill tone="warning" size="sm">
                  {t("symbols:store.personalPhotos")}
                </Pill>
              ) : null}
            </div>
          </TierSurface>
        </DrawerHeader>

        <div className="overflow-y-auto px-4 pb-6">
          {/* App-Store rail: swipe through the set before doing anything. */}
          <SymbolPreviewCarousel tiles={tiles} loading={previewLoading} />

          {/* Pictures are editable in EVERY theme, own or subscribed: a change
              becomes a single override for that activity, so the subscription
              (and every future update from the curator) survives. */}
          <button
            type="button"
            onClick={onOpenMatrix}
            className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-bright px-5 text-base font-bold text-bright-foreground shadow-sm transition-opacity hover:opacity-90"
          >
            <ImageIcon className="h-5 w-5" aria-hidden />
            {t("symbols:store.openMatrixCta", { count: matrixCount })}
          </button>
          {!owned ? (
            <p className="mt-2 text-sm text-muted-foreground">{t("symbols:store.overrideHint")}</p>
          ) : null}

          {owned ? (
            <div className="mt-5 space-y-4">
              <Panel title={t("symbols:store.details")}>
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  {t("symbols:store.form.name")}
                  <SmartInput
                    value={form.name}
                    onChange={(next) => setForm((f) => ({ ...f, name: next }))}
                    title={t("symbols:store.form.name")}
                    className="mt-1 h-12 rounded-2xl border-0 glass-slate text-base shadow-none"
                    triggerClassName="mt-1 rounded-2xl border-0 glass-slate text-base shadow-none"
                  />
                </label>
                <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  {t("symbols:store.form.description")}
                  <SmartInput
                    value={form.description}
                    onChange={(next) => setForm((f) => ({ ...f, description: next }))}
                    title={t("symbols:store.form.description")}
                    className="mt-1 h-12 rounded-2xl border-0 glass-slate text-base shadow-none"
                    triggerClassName="mt-1 rounded-2xl border-0 glass-slate text-base shadow-none"
                  />
                </label>

                {/* Render style: decides which hard constraints the generator sends. */}
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {t("symbols:store.form.designType")}
                  </p>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {(["vector", "photo"] as const).map((style) => (
                      <button
                        key={style}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, designType: style }))}
                        className={cn(
                          "rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition-colors",
                          form.designType === style
                            ? "bg-primary text-primary-foreground"
                            : "bg-card text-foreground ring-1 ring-border/60",
                        )}
                      >
                        {t(`symbols:store.form.designTypeOption.${style}`)}
                        <span className="mt-0.5 block text-sm font-normal opacity-80">
                          {t(`symbols:store.form.designTypeHint.${style}`)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* The style prompt is long by nature — collapsed by default. */}
                <Accordion type="single" collapsible className="rounded-2xl bg-card px-3">
                  <AccordionItem value="prompt" className="border-0">
                    <AccordionTrigger className="py-3 text-xs font-bold uppercase tracking-wide text-muted-foreground hover:no-underline">
                      {t("symbols:store.form.designPromptToggle")}
                    </AccordionTrigger>
                    <AccordionContent className="space-y-2 pb-3">
                      <TextDrawerField
                        label={t("symbols:store.form.designPrompt")}
                        value={form.designPrompt}
                        onChange={(value) => setForm((f) => ({ ...f, designPrompt: value }))}
                        placeholder={t("symbols:store.form.designPromptPlaceholder")}
                        maxLength={2000}
                      />
                      <p className="text-sm text-muted-foreground">
                        {t("symbols:store.form.designPromptHint")}
                      </p>
                      <TextDrawerField
                        label={t("symbols:store.form.hardConstraints")}
                        value={form.hardConstraints}
                        onChange={(value) => setForm((f) => ({ ...f, hardConstraints: value }))}
                        placeholder={t("symbols:store.form.hardConstraintsPlaceholder")}
                        maxLength={1000}
                      />
                      <p className="text-sm text-muted-foreground">
                        {t("symbols:store.form.hardConstraintsHint")}
                      </p>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>

                <div className="grid gap-2 pt-1 sm:grid-cols-2">
                  <AsyncButton
                    className="h-12 w-full rounded-full"
                    onClick={() => onSave(form)}
                    successToast={t("symbols:store.toast.saved")}
                    errorToast={t("symbols:store.toast.saveFailed")}
                  >
                    {t("common:save")}
                  </AsyncButton>
                  {set.isActive ? (
                    <div
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-emerald-600/15 text-base font-bold text-emerald-800 ring-1 ring-inset ring-emerald-600/30"
                      role="status"
                    >
                      <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
                      {t("symbols:store.active")}
                    </div>
                  ) : (
                    <AsyncButton
                      variant="outline"
                      className="h-12 w-full rounded-full"
                      disabled={!canActivate}
                      onClick={onActivate}
                      successToast={t("symbols:store.toast.activated")}
                      errorToast={t("symbols:store.toast.activateFailed")}
                    >
                      {t("symbols:store.activate")}
                    </AsyncButton>
                  )}
                </div>
              </Panel>

              <Panel title={t("symbols:store.sharing.title")}>
                {set.visibility === "private" ? (
                  <>
                    <p className="text-sm text-muted-foreground">
                      {t("symbols:store.sharing.explainer")}
                    </p>
                    {preview ? (
                      <p className="text-sm font-semibold text-foreground">
                        {t("symbols:store.sharing.shareable", { count: preview.shareableCount })}
                        {preview.withheld.length
                          ? ` · ${t("symbols:store.sharing.withheld", { count: preview.withheld.length })}`
                          : ""}
                      </p>
                    ) : null}
                    {preview && preview.withheld.length ? (
                      <ul className="space-y-1">
                        {preview.withheld
                          .filter(
                            (item) => item.reason === "not-canonical" || item.reason === "retired",
                          )
                          .slice(0, 8)
                          .map((item) => (
                            <li
                              key={item.conceptKey}
                              className="flex items-center justify-between gap-2 rounded-2xl bg-card px-3 py-1.5"
                            >
                              <span className="truncate text-sm text-muted-foreground">
                                {item.label || item.conceptKey}
                              </span>
                              {onProposeConcept ? (
                                <AsyncButton
                                  variant="ghost"
                                  className="h-8 shrink-0 rounded-full px-3 text-sm"
                                  onClick={() =>
                                    onProposeConcept({
                                      conceptKey: item.conceptKey,
                                      label: item.label || item.conceptKey,
                                    })
                                  }
                                  successToast={t("symbols:store.proposals.submitted")}
                                  errorToast={t("symbols:store.proposals.failed")}
                                >
                                  {t("symbols:store.proposals.propose")}
                                </AsyncButton>
                              ) : null}
                            </li>
                          ))}
                      </ul>
                    ) : null}
                    {/* Actionable share block: each cause is a jump into the
                        matrix filtered to exactly the rows that cause it. */}
                    {preview && preview.withheld.length && onOpenMatrixFiltered ? (
                      <div className="flex flex-wrap gap-2">
                        {groupWithheldReasons(preview.withheld).map((group) => (
                          <button
                            key={group.reason}
                            type="button"
                            onClick={() =>
                              onOpenMatrixFiltered(group.filter === "photo" ? "photo" : "custom")
                            }
                            className="inline-flex h-9 items-center gap-1.5 rounded-full glass-slate px-3 text-sm font-semibold text-foreground ring-1 ring-border"
                          >
                            {t(`symbols:store.sharing.reason.${group.reason}`, {
                              count: group.items.length,
                              defaultValue: `${group.items.length}`,
                            })}
                            <span className="text-muted-foreground">
                              {t("symbols:store.sharing.show")}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {preview && !preview.canPublish ? (
                      <p className="text-sm font-semibold text-amber-700">
                        {t(`symbols:store.sharing.blocked.${preview.reason ?? "unknown"}`, {
                          defaultValue: t("symbols:store.sharing.blocked.unknown"),
                        })}
                      </p>
                    ) : null}
                    {/* Curator publishing mints the official tier, so the CTA
                        must say so instead of promising a community share. */}
                    {isFounder ? (
                      <p className="rounded-2xl bg-[var(--badge-official)] px-3 py-2 text-sm font-semibold text-[var(--badge-official-fg)]">
                        {t("symbols:store.sharing.curatorNote")}
                      </p>
                    ) : null}
                    <AsyncButton
                      className={
                        isFounder
                          ? "h-12 w-full rounded-full bg-[var(--badge-official)] text-[var(--badge-official-fg)] hover:bg-[var(--badge-official)] hover:opacity-90"
                          : "h-12 w-full rounded-full bg-[var(--badge-community)] text-[var(--badge-community-fg)] hover:bg-[var(--badge-community)] hover:opacity-90"
                      }
                      disabled={!preview?.canPublish}
                      onClick={onPublish}
                      successToast={t("symbols:store.toast.published")}
                      errorToast={t("symbols:store.toast.publishFailed")}
                    >
                      {isFounder ? (
                        <BadgeCheck className="mr-2 h-4 w-4" aria-hidden />
                      ) : (
                        <Globe2 className="mr-2 h-4 w-4" aria-hidden />
                      )}
                      {isFounder
                        ? t("symbols:store.sharing.publishOfficial")
                        : t("symbols:store.sharing.publish")}
                    </AsyncButton>
                  </>
                ) : set.visibility === "community" ? (
                  <AsyncButton
                    variant="outline"
                    className="h-12 w-full rounded-full"
                    onClick={onUnpublish}
                    successToast={t("symbols:store.toast.unpublished")}
                    errorToast={t("symbols:store.toast.unpublishFailed")}
                  >
                    {t("symbols:store.sharing.unpublish")}
                  </AsyncButton>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t("symbols:store.sharing.officialLocked")}
                  </p>
                )}
                {isFounder && onSetOfficial && set.visibility !== "private" ? (
                  <AsyncButton
                    variant="outline"
                    className="h-12 w-full rounded-full"
                    onClick={() => onSetOfficial(set.visibility !== "official")}
                    successToast={t("symbols:store.sharing.officialToast")}
                    errorToast={t("symbols:store.sharing.officialFailed")}
                  >
                    {set.visibility === "official"
                      ? t("symbols:store.sharing.demoteOfficial")
                      : t("symbols:store.sharing.promoteOfficial")}
                  </AsyncButton>
                ) : null}
              </Panel>

              {set.visibility === "private" && !set.isActive ? (
                <AsyncButton
                  variant="ghost"
                  className="h-12 w-full rounded-full text-destructive"
                  onClick={onDelete}
                  successToast={t("symbols:store.toast.deleted")}
                  errorToast={t("symbols:store.toast.deleteFailed")}
                >
                  {t("symbols:store.deleteSet")}
                </AsyncButton>
              ) : null}
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <p className="text-sm text-muted-foreground">
                {set.description || t("symbols:store.noDescription")}
              </p>

              {/* See the whole set before committing to it. */}
              {onOpenBrowse ? (
                <button
                  type="button"
                  onClick={onOpenBrowse}
                  className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-bright px-5 text-base font-bold text-bright-foreground shadow-sm transition-opacity hover:opacity-90"
                >
                  <LayoutGrid className="h-5 w-5" aria-hidden />
                  {t("symbols:store.browse.cta", { count: set.coverageCount })}
                </button>
              ) : null}

              {set.designPrompt ? (
                <Accordion type="single" collapsible className="rounded-3xl bg-muted/40 px-4">
                  <AccordionItem value="prompt" className="border-0">
                    <AccordionTrigger className="py-3 text-xs font-bold uppercase tracking-wide text-muted-foreground hover:no-underline">
                      {t("symbols:store.form.designPromptToggle")}
                    </AccordionTrigger>
                    <AccordionContent className="pb-4 text-sm text-muted-foreground">
                      {set.designPrompt}
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              ) : null}

              <Panel title={t("symbols:store.install.title")}>
                {/* Subscription first: activating keeps this family on the
                    curator's theme, so later updates simply arrive. */}
                {set.isActive ? (
                  /* Already subscribed: a greyed-out button reads as "broken".
                     This is a success state, so it looks like one. */
                  <div
                    className="flex w-full items-center justify-center gap-2 rounded-3xl bg-emerald-600/15 px-4 py-3 text-center text-base font-bold text-emerald-800 ring-1 ring-inset ring-emerald-600/30"
                    role="status"
                  >
                    <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="whitespace-normal break-words">
                      {t("symbols:store.active")}
                    </span>
                  </div>
                ) : (
                  <AsyncButton
                    className="h-auto w-full flex-col gap-0.5 whitespace-normal rounded-3xl px-4 py-3 text-center text-base font-bold"
                    disabled={!canActivate}
                    onClick={onActivate}
                    successToast={t("symbols:store.toast.activated")}
                    errorToast={t("symbols:store.toast.activateFailed")}
                  >
                    <span className="whitespace-normal break-words">
                      {t("symbols:store.subscribe.cta")}
                    </span>
                    <span className="whitespace-normal break-words text-sm font-medium leading-snug opacity-80">
                      {t("symbols:store.subscribe.ctaSub")}
                    </span>
                  </AsyncButton>
                )}
                <p className="text-sm text-muted-foreground">
                  {t("symbols:store.subscribe.explainer")}
                </p>
                <AsyncButton
                  variant="outline"
                  className="h-auto w-full flex-col gap-0.5 rounded-3xl py-3 text-base font-bold"
                  onClick={onInstall}
                  errorToast={t("symbols:store.toast.installFailed")}
                >
                  <span>{t("symbols:store.install.cta")}</span>
                  <span className="text-sm font-medium opacity-80">
                    {t("symbols:store.install.ctaSub")}
                  </span>
                </AsyncButton>
              </Panel>
              <button
                type="button"
                onClick={onReport}
                className="h-12 w-full rounded-full bg-destructive/10 text-sm font-semibold text-destructive"
              >
                {t("symbols:store.report.cta")}
              </button>
              {isFounder && onSetOfficial ? (
                <AsyncButton
                  variant="outline"
                  className="h-12 w-full rounded-full"
                  onClick={() => onSetOfficial(set.visibility !== "official")}
                  successToast={t("symbols:store.sharing.officialToast")}
                  errorToast={t("symbols:store.sharing.officialFailed")}
                >
                  {set.visibility === "official"
                    ? t("symbols:store.sharing.demoteOfficial")
                    : t("symbols:store.sharing.promoteOfficial")}
                </AsyncButton>
              ) : null}
            </div>
          )}
        </div>

        {/* Nested drawers live inside this drawer so Vaul stacks them. */}
        {matrixSlot}
        {browseSlot}
      </DrawerContent>
    </Drawer>
  );
}
