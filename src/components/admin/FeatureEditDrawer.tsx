/**
 * FeatureEditDrawer — founder editing for one catalog feature.
 *
 * The catalog baseline lives in code, but the founder must be able to rewrite
 * any wording in the app without a deploy, so this drawer writes straight to
 * `cms_features` for the locale being edited. Icon and colour world come from
 * the allowlists, never free text.
 *
 * Both languages are edited from the same drawer: switching the language loads
 * the sibling row, so nobody has to hunt for the English twin somewhere else.
 *
 * The public demo never reaches this drawer as an editor: it is rendered only
 * where the founder gate already passed, and the server refuses sandbox writes.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { FEATURE_TIERS, type FeatureTier } from "@elija-os/core/features/featureTier";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { AsyncButton } from "@/components/ui/async-button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Label } from "@/components/ui/label";
import { SmartInput } from "@/components/ui/smart-input";
import { NumberDrawerField } from "@/components/ui/number-drawer-field";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { featureIconComponent, featureWorldClass } from "@/components/features/featureVisual";
import {
  createFeatureImageTicketFn,
  deleteFeature,
  deleteFeatureImageFn,
  fetchAdminFeatures,
  fetchAdminReleases,
  getFeatureImageUrlFn,
  listFeatureImagesFn,
  saveFeature,
} from "@/server/features.functions";
import {
  FEATURE_COLORS,
  FEATURE_ICONS,
  MAX_FEATURE_HEADLINE,
  MAX_FEATURE_SUBHEADLINE,
  type FeatureEntry,
} from "@elija-os/core/features/featureItems";
import {
  IMAGE_ACCEPT_ATTRIBUTE,
  imageExtension,
} from "@elija-os/core/images/compressImage";
import { ImageUploadError } from "@/lib/images/imageUpload";
import { useImageUpload } from "@/lib/images/useImageUpload";
import { cn } from "@/lib/utils";
import { announceCmsPublicContentUpdated } from "@/lib/cms/cmsContentEvents";
import { featureContentFingerprint } from "@/lib/publicMetadata";

/** Feature photos share the private CMS bucket with page media. */
const CMS_IMAGE_BUCKET = "cms";

export type FeatureStudyOption = { slug: string; title: string; whyTitle: string | null };

type Locale = "de" | "en";

export function FeatureEditDrawer({
  feature,
  onClose,
  onSaved,
  getAccessToken,
  studies,
  onLoadStudies,
}: {
  /** `null` = closed. */
  feature: FeatureEntry | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
  getAccessToken: () => Promise<string>;
  studies?: FeatureStudyOption[];
  onLoadStudies?: () => Promise<FeatureStudyOption[]>;
}) {
  const { t } = useTranslation(["features"]);
  const save = useServerFn(saveFeature);
  const remove = useServerFn(deleteFeature);
  const loadAdmin = useServerFn(fetchAdminFeatures);

  const [locale, setLocale] = useState<Locale>("de");
  const [headline, setHeadline] = useState("");
  const [subheadline, setSubheadline] = useState("");
  const [body, setBody] = useState("");
  const [icon, setIcon] = useState<string>("sparkle");
  const [color, setColor] = useState<string>("structure");
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [studySlugs, setStudySlugs] = useState<string[]>([]);
  const [sortOrder, setSortOrder] = useState(0);
  const [topRank, setTopRank] = useState<number | null>(null);
  const [status, setStatus] = useState<"draft" | "published">("published");
  const [tier, setTier] = useState<FeatureTier>("major");
  const [releaseVersion, setReleaseVersion] = useState<string | null>(null);
  const [releases, setReleases] = useState<string[]>([]);
  const loadReleases = useServerFn(fetchAdminReleases);
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [seoContentHash, setSeoContentHash] = useState<string | null>(null);
  const [studyPickerOpen, setStudyPickerOpen] = useState(false);
  const [studyQuery, setStudyQuery] = useState("");
  const [busy, setBusy] = useState(false);

  const apply = useCallback((entry: FeatureEntry) => {
    setLocale(entry.locale as Locale);
    setHeadline(entry.headline);
    setSubheadline(entry.subheadline);
    setBody(entry.bodyMd);
    setIcon(entry.icon);
    setColor(entry.color);
    setImagePath(entry.imagePath);
    setImageUrl(entry.imageUrl ?? null);
    setStudySlugs(entry.studySlugs ?? []);
    setSortOrder(entry.sortOrder);
    setTopRank(entry.topRank);
    // The public list only carries published rows; drafts keep their own flag.
    setStatus(((entry as { status?: string }).status as "draft" | "published") ?? "published");
    setSeoTitle(entry.seoTitle ?? "");
    setSeoDescription(entry.seoDescription ?? "");
    setSeoContentHash(entry.seoContentHash ?? null);
    setTier(entry.tier ?? "major");
    setReleaseVersion(entry.releaseVersion ?? null);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const rows = await loadReleases({ data: { accessToken: await getAccessToken() } }).catch(() => [] as string[]);
      if (active) setReleases(rows);
    })();
    return () => {
      active = false;
    };
  }, [getAccessToken, loadReleases]);

  useEffect(() => {
    if (feature) apply(feature);
  }, [apply, feature]);

  const switchLocale = useCallback(
    async (next: Locale) => {
      if (!feature || next === locale) return;
      setBusy(true);
      try {
        const rows = ((await loadAdmin({
          data: { accessToken: await getAccessToken(), locale: next },
        })) ?? []) as FeatureEntry[];
        const match = rows.find((row) => row.slug === feature.slug);
        if (match) {
          apply(match);
        } else {
          // No translation yet: keep the current text as a starting point.
          setLocale(next);
        }
      } finally {
        setBusy(false);
      }
    },
    [apply, feature, getAccessToken, loadAdmin, locale],
  );

  const openStudies = useCallback(async () => {
    setStudyQuery("");
    setStudyPickerOpen(true);
    if ((studies?.length ?? 0) === 0) await onLoadStudies?.();
  }, [onLoadStudies, studies?.length]);

  /* --- Photo: upload, reuse an earlier one, delete for good --------------- */

  const createTicket = useServerFn(createFeatureImageTicketFn);
  const imageUrlFor = useServerFn(getFeatureImageUrlFn);
  const listImages = useServerFn(listFeatureImagesFn);
  const removeImage = useServerFn(deleteFeatureImageFn);
  const upload = useImageUpload();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [history, setHistory] = useState<Array<{ path: string; url: string | null }>>([]);
  const [imageAllLocales, setImageAllLocales] = useState(true);

  const refreshHistory = useCallback(
    async (slug: string) => {
      const rows = await listImages({ data: { accessToken: await getAccessToken(), slug } }).catch(
        () => [],
      );
      setHistory((rows ?? []) as Array<{ path: string; url: string | null }>);
    },
    [getAccessToken, listImages],
  );

  useEffect(() => {
    if (!feature) {
      setHistory([]);
      return;
    }
    setImageAllLocales(true);
    void refreshHistory(feature.slug);
  }, [feature, refreshHistory]);

  const pickPhoto = useCallback(
    async (file: File) => {
      if (!feature) return;
      try {
        const uploaded = await upload.upload({
          file,
          preset: "feature",
          bucket: CMS_IMAGE_BUCKET,
          visibility: "public",
          requestTicket: async ({ mimeType }) =>
            createTicket({
              data: {
                accessToken: await getAccessToken(),
                slug: feature.slug,
                extension: imageExtension(mimeType),
              },
            }),
        });
        if (!uploaded) return; // an upload was already in flight
        const { url } = await imageUrlFor({
          data: { accessToken: await getAccessToken(), path: uploaded.path },
        });
        setImagePath(uploaded.path);
        setImageUrl(url);
        await refreshHistory(feature.slug);
      } catch (err) {
        const reason = err instanceof ImageUploadError ? err.reason : null;
        toast.error(
          reason === "size"
            ? t("features:editor.imageTooLarge")
            : reason === "type" || reason === "decode"
              ? t("features:editor.imageInvalidType")
              : t("features:editor.imageFailed"),
        );
      }
    },
    [createTicket, feature, getAccessToken, imageUrlFor, refreshHistory, t, upload],
  );

  return (
    <Drawer open={Boolean(feature)} onOpenChange={(next) => !next && onClose()}>
      <DrawerContent overlayClassName="z-[193]" className="z-[194] max-h-[88vh] cms-shell">
        <DrawerHeader>
          <DrawerTitle>{t("features:editor.title")}</DrawerTitle>
        </DrawerHeader>

        {feature ? (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="cms-card space-y-4 p-4">
            <div className="space-y-3 rounded-2xl border border-border p-4">
              <div>
                <Label>{t("features:editor.socialTitle")}</Label>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{t("features:editor.socialHint")}</p>
              </div>
              <TextDrawerField elevated label={t("features:editor.seoTitle")} value={seoTitle} onChange={setSeoTitle} singleLine maxLength={70} />
              <TextDrawerField elevated label={t("features:editor.seoDescription")} value={seoDescription} onChange={setSeoDescription} maxLength={180} />
              <div className="rounded-xl border border-border p-3">
                <p className="text-base font-semibold text-slate-900">{seoTitle.trim() || headline}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{seoDescription.trim() || subheadline}</p>
              </div>
              <p className="text-sm text-slate-700">
                {seoContentHash && seoContentHash !== featureContentFingerprint({ headline, subheadline, bodyMd: body })
                  ? t("features:editor.socialReview")
                  : t(seoTitle || seoDescription ? "features:editor.socialCustom" : "features:editor.socialAutomatic")}
              </p>
            </div>

            <div className="space-y-2">
              <Label>{t("features:editor.language")}</Label>
              <div className="flex gap-2">
                {(["de", "en"] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={locale === key}
                    disabled={busy}
                    onClick={() => void switchLocale(key)}
                    className={cn(
                      "focus-ring min-h-11 rounded-2xl border px-4 text-sm font-medium",
                      locale === key ? "border-primary bg-accent" : "border-border",
                    )}
                  >
                    {t(`features:editor.locale.${key}`)}
                  </button>
                ))}
                {busy ? <Loader2 className="mt-3 h-4 w-4 animate-spin" aria-hidden /> : null}
              </div>
            </div>

            <TextDrawerField
              elevated
              label={t("features:editor.headline")}
              value={headline}
              singleLine
              maxLength={MAX_FEATURE_HEADLINE}
              onChange={setHeadline}
            />
            <TextDrawerField
              elevated
              label={t("features:editor.subheadline")}
              value={subheadline}
              singleLine
              maxLength={MAX_FEATURE_SUBHEADLINE}
              onChange={setSubheadline}
            />
            <TextDrawerField
              elevated
              label={t("features:editor.body")}
              value={body}
              maxLength={900}
              onChange={setBody}
            />

            <div className="space-y-2">
              <Label>{t("features:editor.icon")}</Label>
              <div className="flex flex-wrap gap-2">
                {FEATURE_ICONS.map((key) => {
                  const Icon = featureIconComponent(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-label={key}
                      aria-pressed={icon === key}
                      onClick={() => setIcon(key)}
                      className={cn(
                        "focus-ring grid h-11 w-11 place-items-center rounded-2xl border",
                        icon === key ? "border-primary bg-accent" : "border-border",
                      )}
                    >
                      <Icon className="h-5 w-5" aria-hidden />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("features:editor.color")}</Label>
              <div className="flex flex-wrap gap-2">
                {FEATURE_COLORS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={key}
                    aria-pressed={color === key}
                    onClick={() => setColor(key)}
                    className={cn(
                      featureWorldClass(key),
                      "feature-surface focus-ring h-11 w-11 rounded-2xl",
                      color === key ? "ring-2 ring-primary" : null,
                    )}
                  />
                ))}
              </div>
            </div>

            {/* Optional photo. The icon tile stays the fallback, so a feature is
                never blocked on having a picture. Replacing a photo never
                deletes the old object — the folder below is the history. */}
            <div className="space-y-3">
              <Label>{t("features:editor.image")}</Label>
              <input
                ref={fileInputRef}
                type="file"
                accept={IMAGE_ACCEPT_ATTRIBUTE}
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void pickPhoto(file);
                }}
              />
              <div className="flex items-center gap-3">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt=""
                    className="aspect-[16/9] w-32 rounded-xl border border-border object-cover"
                  />
                ) : (
                  <div className="grid aspect-[16/9] w-32 place-items-center rounded-xl border border-dashed border-border text-muted-foreground">
                    {upload.busy ? (
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                    ) : (
                      <ImagePlus className="h-5 w-5" aria-hidden />
                    )}
                  </div>
                )}
                <div className="flex min-w-0 flex-col gap-2">
                  <AsyncButton
                    variant="outline"
                    disabled={upload.busy}
                    onClick={async () => fileInputRef.current?.click()}
                  >
                    {imagePath
                      ? t("features:editor.imageReplace")
                      : t("features:editor.imagePick")}
                  </AsyncButton>
                  {imagePath ? (
                    <AsyncButton
                      variant="ghost"
                      onClick={async () => {
                        setImagePath(null);
                        setImageUrl(null);
                      }}
                    >
                      {t("features:editor.imageClear")}
                    </AsyncButton>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                aria-pressed={imageAllLocales}
                onClick={() => setImageAllLocales((prev) => !prev)}
                className={cn(
                  "focus-ring min-h-11 w-full rounded-2xl border px-4 text-left text-sm font-medium",
                  imageAllLocales ? "border-primary bg-accent" : "border-border",
                )}
              >
                {imageAllLocales
                  ? t("features:editor.imageAllLocales")
                  : t("features:editor.imageThisLocaleOnly")}
              </button>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("features:editor.imageHistory")}
                </p>
                {history.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("features:editor.imageHistoryEmpty")}
                  </p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {history.map((entry) => (
                      <li key={entry.path} className="relative">
                        <button
                          type="button"
                          aria-label={t("features:editor.imageReuse")}
                          aria-pressed={entry.path === imagePath}
                          onClick={() => {
                            setImagePath(entry.path);
                            setImageUrl(entry.url);
                          }}
                          className={cn(
                            "focus-ring block aspect-[16/9] w-24 overflow-hidden rounded-xl border",
                            entry.path === imagePath
                              ? "border-primary ring-2 ring-primary"
                              : "border-border",
                          )}
                        >
                          {entry.url ? (
                            <img
                              src={entry.url}
                              alt=""
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </button>
                        <AsyncButton
                          variant="ghost"
                          size="icon"
                          aria-label={t("features:editor.imageDelete")}
                          className="absolute -right-1 -top-1 h-8 w-8 rounded-full bg-background text-destructive shadow"
                          onClick={async () => {
                            if (!feature) return;
                            await removeImage({
                              data: {
                                accessToken: await getAccessToken(),
                                slug: feature.slug,
                                path: entry.path,
                              },
                            });
                            if (entry.path === imagePath) {
                              setImagePath(null);
                              setImageUrl(null);
                            }
                            toast.success(t("features:editor.imageDeleted"));
                            await refreshHistory(feature.slug);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </AsyncButton>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("features:editor.studies")}</Label>
              {studySlugs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("features:editor.studiesEmpty")}
                </p>
              ) : (
                <ul className="space-y-1">
                  {studySlugs.map((slug) => (
                    <li
                      key={slug}
                      className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm"
                    >
                      <span className="truncate">
                        {studies?.find((s) => s.slug === slug)?.whyTitle ??
                          studies?.find((s) => s.slug === slug)?.title ??
                          slug}
                      </span>
                      <button
                        type="button"
                        aria-label={t("features:editor.remove")}
                        className="focus-ring grid h-11 w-11 place-items-center rounded-full text-destructive"
                        onClick={() => setStudySlugs((prev) => prev.filter((s) => s !== slug))}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {onLoadStudies ? (
                <AsyncButton variant="outline" className="w-full" onClick={openStudies}>
                  <BookOpen className="mr-2 h-4 w-4" aria-hidden />
                  {t("features:editor.studiesAdd")}
                </AsyncButton>
              ) : null}
            </div>

            <NumberDrawerField
              variant="integer"
              label={t("features:editor.sortOrder")}
              value={sortOrder}
              min={0}
              max={9999}
              onChange={(next) => setSortOrder(typeof next === "number" ? next : 0)}
            />

            <div className="space-y-2">
              <Label>{t("features:editor.topRank")}</Label>
              <div className="flex flex-wrap gap-2">
                {([null, 1, 2, 3, 4, 5] as const).map((rank) => (
                  <button
                    key={String(rank)}
                    type="button"
                    aria-pressed={topRank === rank}
                    onClick={() => setTopRank(rank)}
                    className={cn(
                      "focus-ring min-h-11 rounded-2xl border px-4 text-sm font-medium",
                      topRank === rank ? "border-primary bg-accent" : "border-border",
                    )}
                  >
                    {rank === null ? t("features:editor.topRankNone") : rank}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("features:editor.status")}</Label>
              <div className="flex gap-2">
                {(["published", "draft"] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={status === key}
                    onClick={() => setStatus(key)}
                    className={cn(
                      "focus-ring min-h-11 rounded-2xl border px-4 text-sm font-medium",
                      status === key ? "border-primary bg-accent" : "border-border",
                    )}
                  >
                    {t(`features:editor.statusValue.${key}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("features:editor.tier")}</Label>
              <div className="flex flex-wrap gap-2">
                {FEATURE_TIERS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={tier === key}
                    onClick={() => setTier(key)}
                    className={cn(
                      "focus-ring min-h-11 rounded-2xl border px-4 text-sm font-medium",
                      tier === key ? "border-primary bg-accent" : "border-border",
                    )}
                  >
                    {t(`features:editor.tierValue.${key}`)}
                  </button>
                ))}
              </div>
              <p className="text-sm text-slate-600">{t(`features:editor.tierHint.${tier}`)}</p>
            </div>

            {tier === "update" ? (
              <div className="space-y-2">
                <Label>{t("features:editor.release")}</Label>
                <div className="flex flex-wrap gap-2">
                  {releases.map((version) => (
                    <button
                      key={version}
                      type="button"
                      aria-pressed={releaseVersion === version}
                      onClick={() => setReleaseVersion(version)}
                      className={cn(
                        "focus-ring min-h-11 rounded-2xl border px-4 text-sm font-medium",
                        releaseVersion === version ? "border-primary bg-accent" : "border-border",
                      )}
                    >
                      {version}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <AsyncButton
              className="w-full"
              onClick={async () => {
                await save({
                  data: {
                    accessToken: await getAccessToken(),
                    slug: feature.slug,
                    locale,
                    hubSlug: feature.hubSlug,
                    headline,
                    subheadline,
                    bodyMd: body,
                    iconKey: icon,
                    colorKey: color,
                    imagePath,
                    imageAppliesToAllLocales: imageAllLocales,
                    studySlugs,
                    sortOrder,
                    topRank,
                    status,
                    tier,
                    releaseVersion: tier === "update" ? releaseVersion : null,
                    seoTitle: seoTitle.trim() || null,
                    seoDescription: seoDescription.trim() || null,
                    seoContentHash: seoTitle.trim() || seoDescription.trim()
                      ? featureContentFingerprint({ headline, subheadline, bodyMd: body })
                      : null,
                  },
                });
                announceCmsPublicContentUpdated();
                toast.success(t("features:editor.saved"));
                await onSaved();
                onClose();
              }}
            >
              {t("features:editor.save")}
            </AsyncButton>

            <AsyncButton
              variant="ghost"
              className="w-full text-destructive"
              onClick={async () => {
                await remove({
                  data: { accessToken: await getAccessToken(), slug: feature.slug },
                });
                toast.success(t("features:editor.removed"));
                await onSaved();
                onClose();
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" aria-hidden />
              {t("features:editor.remove")}
            </AsyncButton>
            </div>
          </div>
        ) : null}

        {/* Study picker — project rule: pickers are drawers, one tier above. */}
        <Drawer open={studyPickerOpen} onOpenChange={setStudyPickerOpen}>
          <DrawerContent overlayClassName="z-[195]" className="z-[196] max-h-[85vh] cms-shell">
            <DrawerHeader>
              <DrawerTitle>{t("features:editor.studiesAdd")}</DrawerTitle>
            </DrawerHeader>
            <div className="cms-card mx-4 mb-[max(1rem,env(safe-area-inset-bottom))] min-h-0 flex-1 space-y-1 overflow-y-auto p-4">
              <SmartInput
                value={studyQuery}
                onChange={setStudyQuery}
                placeholder={t("features:editor.studiesSearch")}
                aria-label={t("features:editor.studiesSearch")}
                inputMode="search"
                hideLabel
                className="mb-3 min-h-11"
              />
              {(studies ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("features:editor.studiesNone")}
                </p>
              ) : (
                (studies ?? [])
                  .filter((study) => {
                    const needle = studyQuery.trim().toLocaleLowerCase(locale);
                    return !needle || `${study.whyTitle ?? ""} ${study.title}`.toLocaleLowerCase(locale).includes(needle);
                  })
                  .map((study) => (
                  <button
                    key={study.slug}
                    type="button"
                    className="block w-full rounded-lg border border-border px-3 py-3 text-left text-sm hover:bg-accent"
                    aria-pressed={studySlugs.includes(study.slug)}
                    onClick={() => setStudySlugs((prev) =>
                      prev.includes(study.slug)
                        ? prev.filter((slug) => slug !== study.slug)
                        : prev.length >= 8 ? prev : [...prev, study.slug]
                    )}
                  >
                    <span className="block font-medium text-foreground">{study.whyTitle ?? study.title}</span>
                    {study.whyTitle ? <span className="mt-1 block text-muted-foreground">{study.title}</span> : null}
                    <span className="mt-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {studySlugs.includes(study.slug)
                        ? t("features:editor.studyLinked")
                        : t("features:editor.studyLink")}
                    </span>
                  </button>
                ))
              )}
            </div>
          </DrawerContent>
        </Drawer>
      </DrawerContent>
    </Drawer>
  );
}
