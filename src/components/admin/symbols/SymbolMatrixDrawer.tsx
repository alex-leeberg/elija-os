/**
 * SymbolMatrixDrawer.tsx — the deep, editable concept↔image matrix.
 *
 * Nested inside the set drawer (Vaul NestedRoot), so the first impression stays
 * a clean catalog and heavy editing only appears when the parent asks for it.
 * Presentation only: every action is a callback owned by the route.
 *
 * Each mapped row shows the two facts that decide whether artwork can ever
 * reach the community store — its privacy declaration ("AI generated" /
 * "Personal photo") and whether the activity belongs to the standard
 * vocabulary. Both are visible per row, and the privacy one is correctable.
 * With ~60 rows, filter chips plus a sticky progress header are what make the
 * blocking rows findable at all.
 */

import { IMAGE_ACCEPT_ATTRIBUTE } from "@elija-os/core/images/compressImage";
import { useTranslation } from "react-i18next";

import { AlphaIndexRail, anchorLetter } from "./ui/AlphaIndexRail";
import { ImageLightboxDrawer } from "./ui/ImageLightboxDrawer";
import { ProvenanceBadge } from "./ui/ProvenanceBadge";
import {
  Camera,
  ChevronDown,
  Footprints,
  Loader2,
  Maximize2,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Undo2,
  UserRound,
  ImagePlus,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { resolutionBadgeText } from "@elija-os/core/symbols/imageResolution";

import { AsyncButton } from "@/components/ui/async-button";
import { Pill } from "./ui/Pill";
import { ImageWorkProgress } from "./ui/ImageWorkProgress";
import { ConceptScopeStatusPill } from "@/components/admin/symbols/ConceptScopeDrawer";
import {
  resolveConceptScopeStatus,
  type ConceptScopeStatus,
} from "@elija-os/core/symbols/conceptScope";
import {
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerNestedRoot,
  DrawerTitle,
} from "@/components/ui/drawer";
import { PremiumActionButton } from "@/components/wallet/PremiumActionButton";
import {
  collectMatrixCategories,
  matchesMatrixCategory,
  matchesMatrixFilter,
  matrixFiltersFor,
  summarizeMatrix,
  type MatrixFilterKey,
} from "@elija-os/core/symbols/matrixTriage";

export type MatrixRow = {
  conceptId: string;
  conceptKey: string;
  label: string;
  tags: string[];
  activityPrompt: string | null;
  glyph: string;
  /** Canonical vocabulary membership — non-canonical rows never leave the tenant. */
  isCanonical?: boolean;
  /** Standard-vs-own scope, resolved server-side. */
  scopeStatus?: ConceptScopeStatus;
  /** Micro-step provenance — a step image belongs to a parent activity. */
  parentConceptId?: string | null;
  parentLabel?: string | null;
  asset: null | {
    id: string;
    signedUrl: string | null;
    /** Raw object key — the lightbox uses it to load a sharp copy. */
    storagePath?: string | null;
    altText: string;
    contentType?: "ai_based" | "personal_photo";
    source?: "own" | "override" | "subscribed";
    resolution?:
      | { state: "ok"; width: number; height: number }
      | { state: "legacy"; width: number; height: number }
      | { state: "unknown" };
  };
};

export function SymbolMatrixDrawer({
  open,
  onOpenChange,
  setName,
  rows,
  totalConcepts,
  mappedCount,
  designPrompt,
  generatingConceptId,
  uploadingConceptId,
  justDoneConceptId,
  failedConceptId,
  failedReason = null,
  contentTypeBusyAssetId,
  canEditPrivacy = false,
  originVisibility = null,
  filter = "all",
  onFilterChange,
  queueRemaining = null,
  batchMissingCount,
  batchProgressPercent = null,
  batchLabel = null,
  onGenerateAllMissing,
  onCancelQueue,
  onPickFile,
  onRetryUpload,
  onGenerate,
  onSetContentType,
  onMarkAllAiBased,
  canEditScope = false,
  onOpenScope,
  isFounder = false,
  subscribed = false,
  onResetOverride,
  onOpenParent,
  onMeasureSizes,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  setName: string;
  rows: MatrixRow[];
  totalConcepts: number;
  mappedCount: number;
  designPrompt: string | null;
  generatingConceptId: string | null;
  uploadingConceptId?: string | null;
  justDoneConceptId?: string | null;
  failedConceptId?: string | null;
  /** Why the last upload failed — the reason, not a generic "failed". */
  failedReason?: string | null;
  contentTypeBusyAssetId?: string | null;
  canEditPrivacy?: boolean;
  /** Provenance of the open set — badges an installed store copy. */
  originVisibility?: "official" | "community" | "private" | null;
  filter?: MatrixFilterKey;
  onFilterChange?: (filter: MatrixFilterKey) => void;
  queueRemaining?: number | null;
  /** Live batch progress (0–100) and label for the batch button. */
    batchProgressPercent?: number | null;
  /** Same count the batch drawer plans (only activities with a prompt). */
  batchMissingCount?: number;
  batchLabel?: string | null;
  onGenerateAllMissing?: () => void;
  onCancelQueue?: () => void;
  onPickFile: (row: MatrixRow, file: File) => void;
  onRetryUpload?: (row: MatrixRow) => void;
  onGenerate: (row: MatrixRow) => void;
  onSetContentType?: (row: MatrixRow, contentType: "ai_based" | "personal_photo") => void;
  onMarkAllAiBased?: () => void;
  /** Family admins may change the standard/own scope from right here. */
  canEditScope?: boolean;
  onOpenScope?: (row: MatrixRow) => void;
  /** Founder-only: show the legacy-resolution tag so old artwork can be replaced. */
  isFounder?: boolean;
  /** Subscribed theme: own images are overrides and can be reset. */
  subscribed?: boolean;
  onResetOverride?: (row: MatrixRow) => void;
  /** Jump from a micro-step image to its parent activity image. */
  onOpenParent?: (row: MatrixRow) => void;
  /** Founder-only: measure artwork whose pixel size was never recorded. */
  onMeasureSizes?: () => Promise<void>;
}) {
  const { t } = useTranslation(["symbols", "common"]);

  const summary = summarizeMatrix(rows);
  const photoCount = summary.photos;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState("");
  /** Which picture is open full width; `null` = closed. */
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();
  const visibleRows = useMemo(
    () =>
      rows
        .filter((row) => matchesMatrixFilter(row, filter))
        .filter((row) => matchesMatrixCategory(row, category))
        .filter((row) =>
          needle.length === 0
            ? true
            : row.label.toLowerCase().includes(needle) ||
              (row.parentLabel ?? "").toLowerCase().includes(needle) ||
              row.tags.some((tag) => tag.toLowerCase().includes(needle)),
        )
        .sort((a, b) => a.label.localeCompare(b.label)),
    [rows, filter, category, needle],
  );
  /** A–Z fast track: only letters that actually have rows are tappable. */
  const presentLetters = useMemo(() => {
    const present = new Set<string>();
    for (const row of visibleRows) {
      const letter = anchorLetter(row.label);
      if (letter !== "#") present.add(letter);
    }
    return present;
  }, [visibleRows]);
  /** Category chips mirror the activity library: tags actually in use, busiest first. */
  const categories = useMemo(() => collectMatrixCategories(rows).slice(0, 12), [rows]);
  /** Parent activity → its micro-step rows, so a parent can show them as thumbnails. */
  const stepsByParent = useMemo(() => {
    const map = new Map<string, MatrixRow[]>();
    for (const row of rows) {
      if (!row.parentConceptId) continue;
      const list = map.get(row.parentConceptId) ?? [];
      list.push(row);
      map.set(row.parentConceptId, list);
    }
    return map;
  }, [rows]);
  const queueActive = typeof queueRemaining === "number" && queueRemaining > 0;
  const missingCount = batchMissingCount ?? summary.total - summary.mapped;

  return (
    <DrawerNestedRoot open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[94dvh] border-0 bg-card text-card-foreground">
        <DrawerHeader className="pb-3 text-left">
          <DrawerTitle className="truncate text-[22px] font-bold tracking-tight">
            {t("symbols:store.matrix.title", { name: setName })}
          </DrawerTitle>
          <DrawerDescription>{t("symbols:store.matrix.subtitle")}</DrawerDescription>
          <ProvenanceBadge originVisibility={originVisibility} className="mt-2 self-start" />
          {canEditPrivacy && photoCount > 0 && onMarkAllAiBased ? (
            <button
              type="button"
              onClick={onMarkAllAiBased}
              className="mt-3 inline-flex h-10 items-center justify-center self-start rounded-full bg-muted px-4 text-sm font-semibold text-foreground"
            >
              {t("symbols:store.matrix.markAllAi")}
            </button>
          ) : null}
        </DrawerHeader>

        {/* Sticky triage bar: coverage is always visible, and each cause is one tap away. */}
        <div className="sticky top-0 z-10 border-b border-border/60 bg-card/95 px-4 pb-3 pt-1 backdrop-blur">
          {/* Collapsed by default so the list keeps the screen; one tap reveals every filter. */}
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            className="mb-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-full bg-muted px-4 text-sm font-bold text-foreground"
          >
            <span>
              {mappedCount}
              {totalConcepts > 0 ? `/${totalConcepts}` : ""} {t("symbols:store.mapped")}
              {filter !== "all" || category ? ` · ${t("symbols:store.matrix.filtersActive")}` : ""}
            </span>
            <span className="flex items-center gap-1 text-muted-foreground">
              {t(filtersOpen ? "symbols:store.matrix.filtersHide" : "symbols:store.matrix.filtersShow")}
              <ChevronDown className={`h-4 w-4 transition-transform ${filtersOpen ? "rotate-180" : ""}`} aria-hidden />
            </span>
          </button>
          {filtersOpen ? (<>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="primary" size="sm">
              {mappedCount}
              {totalConcepts > 0 ? `/${totalConcepts}` : ""} {t("symbols:store.mapped")}
            </Pill>
            {photoCount > 0 ? (
              <Pill tone="warning" size="sm">
                {t("symbols:store.matrix.photoCount", { count: photoCount })}
              </Pill>
            ) : null}
            {summary.nonCanonical > 0 ? (
              <Pill size="sm">
                {t("symbols:store.matrix.customCount", { count: summary.nonCanonical })}
              </Pill>
            ) : null}
            {/* Founder-only: how much artwork still waits for a sharper re-upload. */}
            {isFounder && summary.lowRes > 0 ? (
              <Pill tone="warning" size="sm">
                {t("symbols:store.matrix.lowResCount", { count: summary.lowRes })}
              </Pill>
            ) : null}
            {isFounder && onMeasureSizes ? (
              <AsyncButton
                onClick={onMeasureSizes}
                className="h-9 rounded-full bg-muted px-3 text-sm font-bold text-foreground"
              >
                {t("symbols:store.matrix.measureSizes")}
              </AsyncButton>
            ) : null}
          </div>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {matrixFiltersFor(isFounder).map((key) => {
              const active = key === filter;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onFilterChange?.(key)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold transition-colors ${
                    active ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {t(`symbols:store.matrix.filters.${key}`)}
                </button>
              );
            })}
          </div>
          {categories.length > 1 ? (
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategory(null)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold transition-colors ${
                  category === null
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {t("symbols:store.matrix.allCategories")}
              </button>
              {categories.map(({ tag, count }) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setCategory((current) => (current === tag ? null : tag))}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold transition-colors ${
                    category === tag
                      ? "bg-foreground text-background"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {tag} {count}
                </button>
              ))}
            </div>
          ) : null}
          </>) : null}
          <div className="mt-2 flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("symbols:store.matrix.searchPlaceholder")}
                aria-label={t("symbols:store.matrix.searchPlaceholder")}
                className="h-11 w-full rounded-full bg-muted pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground"
              />
            </div>
          </div>
          {onGenerateAllMissing && (missingCount > 0 || queueActive) ? (
            <div className="mt-2 flex items-center gap-2">
              {/* Opens the batch drawer — never starts generating by itself.
                  While a batch runs it shows live progress and reopens it. */}
              <button
                type="button"
                onClick={onGenerateAllMissing}
                className={cn(
                  "relative inline-flex h-11 items-center gap-2 overflow-hidden rounded-full px-4 text-sm font-bold",
                  queueActive ? "bg-sky-600 text-white" : "bg-muted text-foreground",
                )}
              >
                {queueActive ? (
                  <>
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 bg-sky-500 transition-[width] duration-700"
                      style={{ width: `${batchProgressPercent ?? 0}%` }}
                    />
                    <Loader2 className="relative h-4 w-4 animate-spin" aria-hidden />
                    <span className="relative">{batchLabel}</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4" aria-hidden />
                    {t("symbols:batch.button", { count: missingCount })}
                  </>
                )}
              </button>
            </div>
          ) : null}
        </div>

        <div className="relative overflow-y-auto px-4 pb-6 pt-3">
          {/* A–Z fast track — one tap scrolls to the letter. */}
          <AlphaIndexRail present={presentLetters} label={t("symbols:store.matrix.alphabet")} />
          <div className="space-y-3">
            {visibleRows.map((row, index) => {
              const canGenerate = Boolean(row.activityPrompt);
              const uploading = uploadingConceptId === row.conceptId;
              const failed = failedConceptId === row.conceptId;
              const isPhoto = row.asset?.contentType === "personal_photo";
              const isCanonical = row.isCanonical !== false;
              const privacyBusy = Boolean(row.asset && contentTypeBusyAssetId === row.asset.id);
              const letter = anchorLetter(row.label);
              const firstOfLetter =
                letter !== "#" && anchorLetter(visibleRows[index - 1]?.label ?? "") !== letter;
              const legacy = row.asset?.resolution;
              return (
                <article
                  key={row.conceptId}
                  id={`matrix-row-${row.conceptId}`}
                  data-letter-anchor={firstOfLetter ? letter : undefined}
                  className="scroll-mt-4 rounded-3xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-4"
                >
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
                    {/* Tap the thumbnail to see the picture big — 96 px is not
                      enough to judge whether an image works for a child. */}
                    <button
                      type="button"
                      disabled={!row.asset?.signedUrl}
                      onClick={() => setLightboxId(row.conceptId)}
                      aria-label={t("symbols:store.lightbox.title")}
                      className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl glass-slate text-4xl leading-none"
                    >
                      {uploading ? (
                        <span className="h-full w-full animate-pulse bg-muted" aria-hidden />
                      ) : row.asset?.signedUrl ? (
                        <img
                          src={row.asset.signedUrl}
                          alt={row.asset.altText || row.label}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        row.glyph
                      )}
                    </button>
                    <div className="min-w-0">
                      <h4 className="truncate text-base font-bold tracking-tight">{row.label}</h4>
                      {row.tags.length ? (
                        <p className="mt-0.5 truncate text-sm text-muted-foreground">
                          {row.tags.join(", ")}
                        </p>
                      ) : null}
                      {row.parentConceptId ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenParent) {
                              onOpenParent(row);
                              return;
                            }
                            // Default: jump to the parent activity's own image row.
                            onFilterChange?.("all");
                            setCategory(null);
                            setQuery("");
                            window.setTimeout(() => {
                              document
                                .getElementById(`matrix-row-${row.parentConceptId}`)
                                ?.scrollIntoView({ behavior: "smooth", block: "center" });
                            }, 60);
                          }}
                          className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-sm font-bold text-foreground disabled:opacity-70"
                        >
                          <Footprints className="h-3.5 w-3.5 shrink-0" aria-hidden />
                          <span className="truncate">
                            {t("symbols:store.matrix.stepOf", {
                              parent:
                                row.parentLabel ?? t("symbols:store.matrix.stepParentUnknown"),
                            })}
                          </span>
                        </button>
                      ) : null}
                      {/* Parent activity: its micro-step artwork, one tap to edit. */}
                      {!row.parentConceptId &&
                      (stepsByParent.get(row.conceptId)?.length ?? 0) > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {(stepsByParent.get(row.conceptId) ?? []).map((step) => (
                            <button
                              key={step.conceptId}
                              type="button"
                              title={step.label}
                              aria-label={step.label}
                              onClick={() => {
                                onFilterChange?.("all");
                                setCategory(null);
                                setQuery("");
                                window.setTimeout(() => {
                                  document
                                    .getElementById(`matrix-row-${step.conceptId}`)
                                    ?.scrollIntoView({ behavior: "smooth", block: "center" });
                                }, 60);
                              }}
                              className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-muted text-lg leading-none"
                            >
                              {step.asset?.signedUrl ? (
                                <img
                                  src={step.asset.signedUrl}
                                  alt=""
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                step.glyph
                              )}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {row.asset ? (
                          <button
                            type="button"
                            /* Own pictures (and own overrides) are declarable;
                             a curator's original is not ours to relabel. */
                            disabled={
                              !canEditPrivacy ||
                              row.asset?.source === "subscribed" ||
                              privacyBusy ||
                              !onSetContentType
                            }
                            onClick={() =>
                              onSetContentType?.(row, isPhoto ? "ai_based" : "personal_photo")
                            }
                            title={
                              row.asset?.source === "subscribed"
                                ? t("symbols:store.matrix.privacyLockedHint")
                                : canEditPrivacy
                                  ? t("symbols:store.matrix.privacyToggleHint")
                                  : undefined
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-bold disabled:opacity-60 ${
                              isPhoto ? "bg-amber-100 text-amber-900" : "bg-sky-100 text-sky-900"
                            }`}
                          >
                            {privacyBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                            ) : isPhoto ? (
                              <Camera className="h-3.5 w-3.5" aria-hidden />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" aria-hidden />
                            )}
                            {isPhoto
                              ? t("symbols:store.matrix.privacyPhoto")
                              : t("symbols:store.matrix.privacyAi")}
                          </button>
                        ) : null}
                        {/* Second withheld reason — and now changeable in place. */}
                        <ConceptScopeStatusPill
                          status={row.scopeStatus ?? resolveConceptScopeStatus({ isCanonical })}
                          onClick={canEditScope && onOpenScope ? () => onOpenScope(row) : undefined}
                        />
                        {subscribed && row.asset?.source === "subscribed" ? (
                          <Pill size="sm" tone="primary">
                            {t("symbols:store.matrix.sourceCurated")}
                          </Pill>
                        ) : null}
                        {subscribed && row.asset?.source === "override" ? (
                          <Pill size="sm">{t("symbols:store.matrix.sourceOverride")}</Pill>
                        ) : null}
                        {isFounder && legacy && legacy.state !== "unknown" ? (
                          <Pill size="sm" tone={legacy.state === "legacy" ? "warning" : "neutral"}>
                            <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                            {resolutionBadgeText(legacy)}
                          </Pill>
                        ) : null}
                      </div>
                      {subscribed && row.asset?.source === "override" && onResetOverride ? (
                        <button
                          type="button"
                          onClick={() => onResetOverride(row)}
                          className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-full bg-muted px-3 text-sm font-bold text-foreground"
                        >
                          <Undo2 className="h-4 w-4" aria-hidden />
                          {t("symbols:store.matrix.resetOverride")}
                        </button>
                      ) : null}
                      {!isCanonical ? (
                        <p className="mt-1.5 text-sm text-muted-foreground">
                          {t("symbols:store.matrix.conceptCustomHint")}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {failed ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-destructive/10 px-3 py-2">
                      <span className="text-sm font-semibold text-destructive">
                        {failedReason
                          ? t(`symbols:store.matrix.uploadFailedReason.${failedReason}`)
                          : t("symbols:store.matrix.uploadFailed")}
                      </span>
                      {onRetryUpload ? (
                        <button
                          type="button"
                          onClick={() => onRetryUpload(row)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold text-foreground"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                          {t("symbols:store.matrix.uploadRetry")}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {uploading || generatingConceptId === row.conceptId || justDoneConceptId === row.conceptId ? (
                    <ImageWorkProgress
                      className="mt-3 sm:max-w-md"
                      kind={justDoneConceptId === row.conceptId && !uploading && generatingConceptId !== row.conceptId ? "done" : uploading ? "upload" : "generate"}
                    />
                  ) : (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-start">
                    <label
                      className={`inline-flex h-11 items-center justify-center gap-2 rounded-full bg-slate-100 px-4 text-sm font-semibold text-slate-800 ring-1 ring-slate-200 sm:w-44 ${
                        uploading ? "cursor-wait opacity-60" : "cursor-pointer"
                      }`}
                    >
                      <Upload className="h-4 w-4 shrink-0" aria-hidden />
                      {row.asset
                          ? t("symbols:store.matrix.replace")
                          : t("symbols:store.matrix.upload")}
                      <input
                        type="file"
                        accept={IMAGE_ACCEPT_ATTRIBUTE}
                        disabled={uploading}
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) onPickFile(row, file);
                        }}
                      />
                    </label>

                    {/* Premium entry point: price lives inside the generator drawer. */}
                    <PremiumActionButton
                      action="symbol_generation"
                      hidePrice
                      onClick={() => onGenerate(row)}
                      disabled={
                        !canGenerate ||
                        generatingConceptId === row.conceptId ||
                        uploading ||
                        queueActive
                      }
                      className="h-11 w-full gap-2 px-4 text-sm sm:w-56"
                    >
                      <ImagePlus className="h-4 w-4 shrink-0" aria-hidden />
                      {t("symbols:generator.generateWithAi")}
                    </PremiumActionButton>
                  </div>
                  )}
                  {!canGenerate ? (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {t("symbols:store.matrix.activityPromptMissing")}
                    </p>
                  ) : null}
                </article>
              );
            })}
            {rows.length === 0 ? (
              <p className="rounded-3xl bg-muted/40 p-6 text-center text-sm text-muted-foreground">
                {t("symbols:store.matrix.empty")}
              </p>
            ) : visibleRows.length === 0 ? (
              <p className="rounded-3xl bg-muted/40 p-6 text-center text-sm text-muted-foreground">
                {t("symbols:store.matrix.filterEmpty")}
              </p>
            ) : null}
          </div>
        </div>
        <ImageLightboxDrawer
          items={visibleRows
            .filter((row) => row.asset?.signedUrl)
            .map((row) => ({
              id: row.conceptId,
              label: row.label,
              url: row.asset!.signedUrl!,
              storagePath: row.asset?.storagePath ?? null,
            }))}
          startId={lightboxId}
          onOpenChange={(open) => {
            if (!open) setLightboxId(null);
          }}
        />
      </DrawerContent>
    </DrawerNestedRoot>
  );
}
