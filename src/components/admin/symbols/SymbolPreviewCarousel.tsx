/**
 * SymbolPreviewCarousel.tsx — App-Store-style screenshot rail.
 *
 * Horizontal snap scroller showing the first ~10 symbols of a set. Each tile is
 * a proper "screenshot card": artwork on top, the activity name captioned below
 * so a browsing parent knows what they are looking at. Pure presentation: it
 * renders whatever preview assets the caller already has, it never fetches.
 */

import { useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { ImageLightboxDrawer } from "./ui/ImageLightboxDrawer";

export type PreviewTile = {
  id: string;
  signedUrl: string | null;
  altText: string;
  /** Raw object key — lets the lightbox load a sharp copy, not the thumbnail. */
  storagePath?: string | null;
  /** Activity name shown as the caption; omitted where unknown. */
  label?: string | null;
};

export function SymbolPreviewCarousel({
  tiles,
  className,
  limit = 10,
  loading = false,
}: {
  tiles: PreviewTile[];
  className?: string;
  limit?: number;
  /** Live artwork for the opened set is still in flight — show placeholders. */
  loading?: boolean;
}) {
  const { t } = useTranslation(["symbols"]);
  const shown = tiles.slice(0, limit);
  /** Thumbnails are too small to judge artwork — a tap opens it big. */
  const [lightboxId, setLightboxId] = useState<string | null>(null);

  if (loading && shown.length === 0) {
    return (
      <div
        className={cn("-mx-4 flex gap-3 overflow-hidden px-4 pb-2 pt-0.5", className)}
        aria-hidden
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="w-[172px] shrink-0 animate-pulse overflow-hidden rounded-[22px] bg-card ring-1 ring-black/[0.06]"
          >
            <div className="aspect-square w-full rounded-[20px] bg-muted/60" />
            <div className="min-h-[2.75rem] px-3 py-2.5">
              <div className="h-3 w-4/5 rounded-full bg-muted/60" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (shown.length === 0) {
    return (
      <p className="rounded-3xl bg-muted/40 p-6 text-center text-sm text-muted-foreground">
        {t("symbols:store.preview.empty")}
      </p>
    );
  }

  return (
    <div
      className={cn(
        "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 pt-0.5 no-scrollbar [scroll-padding-inline:1rem]",
        className,
      )}
    >
      {shown.map((tile) => (
        <figure
          key={tile.id}
          className="w-[172px] shrink-0 snap-start overflow-hidden rounded-[22px] bg-card shadow-[0_1px_0_0_rgb(255_255_255/0.6)_inset,0_10px_26px_-18px_rgb(0_0_0/0.35)] ring-1 ring-black/[0.06] transition-transform duration-150 ease-out active:scale-[0.985]"
        >
          <div className="aspect-square w-full overflow-hidden rounded-[20px] bg-background">
            {tile.signedUrl ? (
              <button
                type="button"
                onClick={() => setLightboxId(tile.id)}
                aria-label={t("symbols:store.lightbox.title")}
                className="block h-full w-full"
              >
                <img
                  src={tile.signedUrl}
                  alt={tile.altText}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </button>
            ) : null}
          </div>
          <figcaption className="line-clamp-2 min-h-[2.75rem] px-3 py-2.5 text-sm font-semibold leading-tight tracking-tight text-foreground">
            {tile.label || tile.altText}
          </figcaption>
        </figure>
      ))}
      <ImageLightboxDrawer
        items={shown
          .filter((tile) => tile.signedUrl)
          .map((tile) => ({
            id: tile.id,
            label: tile.label || tile.altText,
            url: tile.signedUrl as string,
            storagePath: tile.storagePath ?? null,
          }))}
        startId={lightboxId}
        onOpenChange={(open) => {
          if (!open) setLightboxId(null);
        }}
      />
    </div>
  );
}
