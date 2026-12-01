import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";

import { LucideDynamicIcon, SAFE_TAG_ICONS, type TagIconName } from "@/components/admin/LucideDynamicIcon";
import { ICON_CATALOG, ICON_CATEGORIES, type IconCategoryId } from "@/components/admin/iconCatalog";
import { filterIconCatalog } from "@/components/admin/iconCatalogFilter";
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { layerClass } from "@elija-os/core/ui/layers";

export type IconPickerDrawerProps = {
  value: string;
  onChange: (name: string) => void;
  /** Optional restricted allowlist; defaults to the full central catalog. */
  iconSet?: ReadonlyArray<TagIconName>;
  title?: string;
  fallbackGlyph?: string;
  className?: string;
  triggerClassName?: string;
  /** Shows a "no symbol" choice that calls onChange(""). */
  allowClear?: boolean;
};

/**
 * The one central symbol picker: light settings-style Vaul drawer with
 * category filter chips (multi-select) and a keyword search (DE/EN).
 */
export function IconPickerDrawer({
  value,
  onChange,
  iconSet,
  title,
  fallbackGlyph,
  className,
  triggerClassName,
  allowClear,
}: IconPickerDrawerProps) {
  const { t } = useTranslation("symbols");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cats, setCats] = useState<IconCategoryId[]>([]);

  const names = useMemo(() => {
    if (iconSet && iconSet !== SAFE_TAG_ICONS) {
      const q = query.trim().toLowerCase();
      return iconSet.filter((n) => !q || n.includes(q)) as string[];
    }
    const fromCatalog = filterIconCatalog(ICON_CATALOG, query, cats).map((e) => e.name);
    if (cats.length || query.trim()) return fromCatalog;
    const extra = SAFE_TAG_ICONS.filter((n) => !fromCatalog.includes(n));
    return [...fromCatalog, ...extra];
  }, [iconSet, query, cats]);

  const toggleCat = (id: IconCategoryId) =>
    setCats((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <button
          type="button"
          aria-label={title ?? t("iconPicker.title")}
          className={cn(
            "inline-flex h-12 w-16 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-900 transition-colors hover:bg-slate-50",
            triggerClassName,
          )}
        >
          <LucideDynamicIcon
            name={value}
            className="h-6 w-6"
            fallback={<span className="text-2xl leading-none text-slate-500">{fallbackGlyph ?? (value || "□")}</span>}
          />
        </button>
      </DrawerTrigger>
      <DrawerContent overlayClassName={layerClass("focusEditor", "overlay")} className={cn("flex max-h-[88dvh] flex-col overscroll-contain bg-slate-50 text-slate-900", layerClass("focusEditor", "content"), className)}>
        <div className="flex shrink-0 flex-col gap-3 border-b border-slate-200 px-4 pb-3 pt-2">
          <DrawerTitle className="text-lg font-semibold text-slate-900">{title ?? t("iconPicker.title")}</DrawerTitle>
          {/* design-lint-ok — inline icon search box, not a keyboard-occluded form field. */}
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("iconPicker.search")}
            className="h-11 bg-white text-base text-slate-900"
          />
          {!iconSet || iconSet === SAFE_TAG_ICONS ? (
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {ICON_CATEGORIES.map((c) => {
                const on = cats.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleCat(c.id)}
                    className={cn(
                      "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors",
                      on ? "border-sky-700 bg-sky-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
                    )}
                  >
                    <LucideDynamicIcon name={c.icon} className="h-4 w-4" />
                    {t(`iconPicker.cat.${c.id}`)}
                  </button>
                );
              })}
              {cats.length ? (
                <button type="button" onClick={() => setCats([])} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                  <X className="h-4 w-4" aria-hidden /> {t("iconPicker.clearFilters")}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10">
            {allowClear ? (
              <button
                type="button"
                onClick={() => { onChange(""); setOpen(false); }}
                className={cn("flex h-14 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-xs font-semibold uppercase text-slate-700", !value && "ring-2 ring-sky-700")}
              >
                {t("iconPicker.none")}
              </button>
            ) : null}
            {names.map((name) => {
              const active = name === value;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => { onChange(name); setOpen(false); }}
                  className={cn(
                    "flex h-14 items-center justify-center rounded-xl bg-white text-slate-800 shadow-sm ring-1 ring-slate-200 transition-colors hover:bg-sky-50",
                    active && "bg-sky-100 ring-2 ring-sky-700",
                  )}
                  aria-label={name}
                  title={name}
                >
                  <LucideDynamicIcon name={name} className="h-6 w-6" />
                </button>
              );
            })}
            {names.length === 0 ? (
              <p className="col-span-full px-2 py-6 text-center text-base text-slate-700">{t("iconPicker.empty")}</p>
            ) : null}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
