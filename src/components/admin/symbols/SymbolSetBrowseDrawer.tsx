/**
 * SymbolSetBrowseDrawer.tsx — read-only "see everything before you activate".
 *
 * Nested drawer showing every symbol of a foreign (Official/Community) set as
 * artwork + activity name. No edit affordances at all: browsing a set you do
 * not own must never be able to write.
 */

import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";

import { ImageLightboxDrawer } from "./ui/ImageLightboxDrawer";

export type BrowseTile = {
  conceptId: string;
  label: string;
  signedUrl: string | null;
  /** Raw object key — lets the lightbox load a sharp copy, not the thumbnail. */
  storagePath?: string | null;
  altText: string;
};

export function SymbolSetBrowseDrawer({
  open,
  onOpenChange,
  setName,
  tiles,
  loading = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  setName: string;
  tiles: BrowseTile[];
  loading?: boolean;
}) {
  const { t } = useTranslation(["symbols"]);
  /** Browsing is read-only, but a tap may still open the picture big. */
  const [lightboxId, setLightboxId] = useState<string | null>(null);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92dvh] border-0 bg-card text-card-foreground">
        <DrawerHeader className="pb-2 text-left">
          <DrawerTitle className="truncate text-[20px] font-bold tracking-tight">
            {setName}
          </DrawerTitle>
          <DrawerDescription className="text-sm text-muted-foreground">
            {t("symbols:store.browse.subtitle", { count: tiles.length })}
          </DrawerDescription>
        </DrawerHeader>

        <div className="overflow-y-auto px-4 pb-8">
          {loading ? (
            <div className="grid grid-cols-3 gap-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="aspect-square w-full rounded-2xl" />
                  <Skeleton className="h-3 w-3/4 rounded-full" />
                </div>
              ))}
            </div>
          ) : tiles.length === 0 ? (
            <p className="rounded-3xl bg-muted/40 p-6 text-center text-sm text-muted-foreground">
              {t("symbols:store.preview.empty")}
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {tiles.map((tile) => (
                <figure key={tile.conceptId} className="min-w-0">
                  <div className="aspect-square w-full overflow-hidden rounded-2xl bg-background ring-1 ring-black/[0.05]">
                    {tile.signedUrl ? (
                      <button
                        type="button"
                        onClick={() => setLightboxId(tile.conceptId)}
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
                  <figcaption className="mt-1.5 line-clamp-2 text-sm font-semibold leading-tight text-muted-foreground">
                    {tile.label}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
        <ImageLightboxDrawer
          items={tiles
            .filter((tile) => tile.signedUrl)
            .map((tile) => ({
              id: tile.conceptId,
              label: tile.label,
              url: tile.signedUrl as string,
              storagePath: tile.storagePath ?? null,
            }))}
          startId={lightboxId}
          onOpenChange={(open) => {
            if (!open) setLightboxId(null);
          }}
        />
      </DrawerContent>
    </Drawer>
  );
}
