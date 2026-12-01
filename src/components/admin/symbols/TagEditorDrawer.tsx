/**
 * TagEditorDrawer — one real editor for ONE category, built like the activity
 * editor: cards, plain-language labels, one save button.
 *
 * Why it exists: categories used to be editable only through two unlabelled
 * squares (icon + cover) in a list. A parent could not rename a category, could
 * not decide what the CHILD reads on its tile, and could not hide a category
 * from the child's screen at all.
 *
 * Founder-only extra (violet box): write the same values as the shared standard
 * that every account inherits. The server re-verifies that gate.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Image as ImageIcon, Tag as TagIcon } from "lucide-react";

import { IconPickerDrawer } from "@/components/admin/IconPickerDrawer";
import { LucideDynamicIcon } from "@/components/admin/LucideDynamicIcon";
import { AsyncButton } from "@/components/ui/async-button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { GlassPanel } from "@/components/ui/glass-panel";
import { IconChip } from "@/components/ui/icon-chip";
import { SmartInput } from "@/components/ui/smart-input";
import { Switch } from "@/components/ui/switch";
import { FounderOnlyCard } from "@/components/admin/symbols/editor/FounderOnlyCard";
import { cn } from "@/lib/utils";

/** Mirrors the resolved `availableTags` row; every derived field is optional so
 *  an older cached state can still open the editor. */
export type TagEditorRow = {
  tag: string;
  usageCount: number;
  kidReach?: number;
  lucideIcon?: string | null;
  coverAssetId?: string | null;
  coverUrl?: string | null;
  /** The ONE picture chosen/uploaded for the child's tile (storage path + url). */
  kidCoverPath?: string | null;
  kidCoverUrl?: string | null;
  kidCoverMode?: string | null;
  parentLabel?: string | null;
  kidLabel?: string | null;
  kidVisible?: boolean;
  ownDisplayLabel?: string | null;
  ownKidLabel?: string | null;
  top?: { glyph?: string | null } | null;
};

export type TagEditorCoverOption = {
  assetId: string;
  label: string;
  url: string;
  /** Storage object key — what gets persisted as the category picture. */
  storagePath?: string | null;
};

export type TagEditorPatch = {
  tagName: string;
  lucideIcon?: string | null;
  coverSymbolAssetId?: string | null;
  displayLabel?: string | null;
  kidLabel?: string | null;
  kidVisible?: boolean;
  kidCoverPath?: string | null;
  kidCoverMode?: "collage" | "image";
  applyToAllAccounts?: boolean;
};

export function TagEditorDrawer({
  row,
  coverOptions,
  isFounder,
  onOpenChange,
  onSave,
  onUploadCover,
}: {
  row: TagEditorRow | null;
  coverOptions: TagEditorCoverOption[];
  isFounder: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (patch: TagEditorPatch) => Promise<void>;
  /** Uploads one file and resolves with its storage path + a preview url. */
  onUploadCover: (
    tagName: string,
    file: File,
    shared: boolean,
  ) => Promise<{ storagePath: string; previewUrl: string } | null>;
}) {
  const { t } = useTranslation(["symbols", "common"]);

  const [displayLabel, setDisplayLabel] = useState("");
  const [kidLabel, setKidLabel] = useState("");
  const [icon, setIcon] = useState("");
  const [coverAssetId, setCoverAssetId] = useState<string | null>(null);
  // Collage is the standard; "image" paints exactly the picture chosen below.
  const [coverMode, setCoverMode] = useState<"collage" | "image">("collage");
  const [coverPath, setCoverPath] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [kidVisible, setKidVisible] = useState(true);
  const [shareStandard, setShareStandard] = useState(false);

  // The drawer is a form over one row: refill it whenever another category opens.
  useEffect(() => {
    if (!row) return;
    setDisplayLabel(row.ownDisplayLabel ?? "");
    setKidLabel(row.ownKidLabel ?? "");
    setIcon(row.lucideIcon ?? "");
    setCoverAssetId(row.coverAssetId ?? null);
    setCoverMode(row.kidCoverMode === "image" ? "image" : "collage");
    setCoverPath(row.kidCoverPath ?? null);
    setCoverPreview(row.kidCoverUrl ?? null);
    setUploading(false);
    setKidVisible(row.kidVisible !== false);
    setShareStandard(false);
  }, [row]);

  const preview = useMemo(() => {
    const parent = displayLabel.trim() || row?.parentLabel || row?.tag || "";
    return { parent, kid: kidLabel.trim() || row?.kidLabel || parent };
  }, [displayLabel, kidLabel, row]);

  return (
    <Drawer open={Boolean(row)} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92dvh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-[22px] font-bold tracking-tight">
            {preview.parent}
          </DrawerTitle>
          <DrawerDescription>
            {t("symbols:tagEditor.reach", {
              reach: row?.kidReach ?? 0,
              total: row?.usageCount ?? 0,
            })}
          </DrawerDescription>
        </DrawerHeader>

        <div className="space-y-4 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {/* ── Names ───────────────────────────────────────────────────── */}
          <GlassPanel className="space-y-4 p-4">
            <div className="flex items-start gap-3">
              <IconChip size="sm" tone="violet">
                <TagIcon className="h-4 w-4" />
              </IconChip>
              <div className="min-w-0">
                <h4 className="text-base font-semibold text-foreground">
                  {t("symbols:tagEditor.namesTitle")}
                </h4>
                <p className="mt-0.5 text-sm text-slate-700">{t("symbols:tagEditor.namesHint")}</p>
              </div>
            </div>

            <div className="space-y-2">
              <SmartInput
                id="tag-display-label"
                value={displayLabel}
                onChange={setDisplayLabel}
                label={t("symbols:tagEditor.parentName")}
                placeholder={row?.parentLabel ?? row?.tag ?? ""}
                className="h-11 text-base"
              />
            </div>

            <div className="space-y-2">
              <SmartInput
                id="tag-kid-label"
                value={kidLabel}
                onChange={setKidLabel}
                label={t("symbols:tagEditor.kidName")}
                placeholder={row?.kidLabel ?? ""}
                className="h-11 text-base"
              />
              <p className="text-sm text-slate-700">
                {t("symbols:tagEditor.kidNameHint", { label: preview.kid })}
              </p>
            </div>
          </GlassPanel>

          {/* ── Symbol + picture ────────────────────────────────────────── */}
          <GlassPanel className="space-y-4 p-4">
            <div className="flex items-start gap-3">
              <IconChip size="sm" tone="blue">
                <ImageIcon className="h-4 w-4" />
              </IconChip>
              <div className="min-w-0">
                <h4 className="text-base font-semibold text-foreground">
                  {t("symbols:tagEditor.lookTitle")}
                </h4>
                <p className="mt-0.5 text-sm text-slate-700">{t("symbols:tagEditor.lookHint")}</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex flex-col items-center gap-1">
                <IconPickerDrawer
                  value={icon}
                  title={t("symbols:tagIcons.iconFor", { tag: preview.parent })}
                  fallbackGlyph={row?.top?.glyph ?? undefined}
                  triggerClassName="h-11 w-11 rounded-2xl"
                  onChange={(name) => setIcon(name)}
                />
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  {t("symbols:tagIcons.iconAction")}
                </span>
              </div>
              <div className="flex min-w-0 flex-1 items-center gap-2 text-sm text-slate-700">
                {icon ? (
                  <>
                    <LucideDynamicIcon name={icon} className="h-4 w-4" />
                    <span className="truncate">{icon}</span>
                  </>
                ) : (
                  <span>{t("symbols:tagEditor.noIcon")}</span>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground">
                {t("symbols:tagEditor.coverTitle")}
              </p>
              <p className="text-sm text-slate-700">{t("symbols:tagEditor.coverHint")}</p>

              {/* Collage is the standard; a single picture is the deliberate override. */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCoverMode("collage")}
                  className={cn(
                    "min-h-11 rounded-2xl border border-border px-3 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    coverMode === "collage" && "ring-2 ring-primary",
                  )}
                >
                  {t("symbols:tagCover.collage")}
                </button>
                <button
                  type="button"
                  onClick={() => setCoverMode("image")}
                  disabled={!coverPath && coverOptions.length === 0}
                  className={cn(
                    "min-h-11 rounded-2xl border border-border px-3 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                    coverMode === "image" && "ring-2 ring-primary",
                  )}
                >
                  {t("symbols:tagCover.single")}
                </button>
                <label
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center rounded-2xl border border-border px-3 text-sm font-semibold text-foreground focus-within:ring-2 focus-within:ring-ring",
                    uploading && "opacity-60",
                  )}
                >
                  {uploading ? t("symbols:tagCover.uploading") : t("symbols:tagCover.upload")}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={uploading || !row}
                    onChange={async (event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file || !row) return;
                      setUploading(true);
                      try {
                        const result = await onUploadCover(
                          row.tag,
                          file,
                          isFounder && shareStandard,
                        );
                        if (result) {
                          setCoverPath(result.storagePath);
                          setCoverPreview(result.previewUrl);
                          setCoverMode("image");
                        }
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                </label>
              </div>

              {coverMode === "image" && coverPreview ? (
                <img
                  src={coverPreview}
                  alt={preview.parent}
                  className="aspect-square w-28 rounded-2xl border border-border object-cover"
                />
              ) : null}

              {coverOptions.length > 0 ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {coverOptions.map((option) => (
                    <button
                      key={option.assetId}
                      type="button"
                      onClick={() => {
                        setCoverAssetId(option.assetId);
                        setCoverPath(option.storagePath ?? null);
                        setCoverPreview(option.url);
                        setCoverMode("image");
                      }}
                      className={cn(
                        "overflow-hidden rounded-2xl border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        coverMode === "image" &&
                          option.storagePath &&
                          option.storagePath === coverPath &&
                          "ring-2 ring-primary",
                      )}
                    >
                      <img
                        src={option.url}
                        alt={option.label}
                        className="aspect-square w-full object-cover"
                      />
                      <span className="block truncate px-1 py-1 text-sm text-slate-700">
                        {option.label}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </GlassPanel>

          {/* ── Child's screen ─────────────────────────────────────────── */}
          <GlassPanel className="p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h4 className="text-base font-semibold text-foreground">
                  {t("symbols:tagEditor.visibleTitle")}
                </h4>
                <p className="mt-0.5 text-sm text-slate-700">
                  {t("symbols:tagEditor.visibleHint")}
                </p>
              </div>
              <Switch
                checked={kidVisible}
                onCheckedChange={setKidVisible}
                aria-label={t("symbols:tagEditor.visibleTitle")}
              />
            </div>
          </GlassPanel>

          {isFounder ? (
            <FounderOnlyCard
              title={t("symbols:tagEditor.standardTitle")}
              hint={t("symbols:tagEditor.standardHint")}
            >
              <div className="flex items-center justify-between gap-4">
                <span className="text-base text-foreground">
                  {t("symbols:tagEditor.standardToggle")}
                </span>
                <Switch
                  checked={shareStandard}
                  onCheckedChange={setShareStandard}
                  aria-label={t("symbols:tagEditor.standardToggle")}
                />
              </div>
            </FounderOnlyCard>
          ) : null}

          <AsyncButton
            className="h-11 w-full text-base"
            errorToast={t("symbols:tagEditor.saveFailed")}
            successToast={t("symbols:tagEditor.saved")}
            onClick={async () => {
              if (!row) return;
              await onSave({
                tagName: row.tag,
                lucideIcon: icon.trim() ? icon.trim() : null,
                coverSymbolAssetId: coverAssetId,
                kidCoverPath: coverMode === "image" ? coverPath : null,
                kidCoverMode: coverMode,
                displayLabel: displayLabel.trim() ? displayLabel.trim() : null,
                kidLabel: kidLabel.trim() ? kidLabel.trim() : null,
                kidVisible,
                ...(isFounder && shareStandard ? { applyToAllAccounts: true } : {}),
              });
              onOpenChange(false);
            }}
          >
            {t("symbols:tagEditor.save")}
          </AsyncButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
