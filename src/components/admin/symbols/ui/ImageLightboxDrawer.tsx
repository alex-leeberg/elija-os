/**
 * ImageLightboxDrawer — tap a thumbnail, see the picture big.
 *
 * The picture lists show 96 px thumbnails, which is too small to judge whether
 * an image actually works for a child. This opens the same picture full width
 * in a Vaul drawer (swipe down to close, like every other picker here), with
 * left/right stepping through the visible list.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useSymbolImageVariant } from "@/lib/symbols/useSymbolImageVariant";

export type LightboxItem = {
  id: string;
  label: string;
  url: string;
  /** Raw object key — lets the big view load a sharp copy instead of the 256 px thumb. */
  storagePath?: string | null;
};


export function ImageLightboxDrawer({
  items,
  startId,
  onOpenChange,
}: {
  items: readonly LightboxItem[];
  /** `null` closes the drawer. */
  startId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["symbols", "common"]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!startId) return;
    const next = items.findIndex((item) => item.id === startId);
    setIndex(next >= 0 ? next : 0);
  }, [startId, items]);

  const current = items[index];
  /* Full-width on a phone/tablet ≈ 640 CSS px; the thumbnail stays visible
     until the sharp copy lands, so the drawer never opens empty. */
  const sharpUrl = useSymbolImageVariant(current?.storagePath, 640);
  return (
    <Drawer open={Boolean(startId) && Boolean(current)} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92dvh] border-0 bg-card text-card-foreground">
        <DrawerHeader className="px-4 pb-2 text-left">
          <DrawerTitle className="truncate text-lg font-bold tracking-tight">
            {current?.label}
          </DrawerTitle>
          <DrawerDescription className="sr-only">
            {t("symbols:store.lightbox.title")}
          </DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-6">
          {current ? (
            <img
              src={sharpUrl ?? current.url}
              alt={current.label}
              className="aspect-square w-full rounded-3xl object-cover"
            />
          ) : null}

          {items.length > 1 ? (
            <div className="mt-3 flex items-center justify-between gap-3">
              <button
                type="button"
                aria-label={t("symbols:store.lightbox.prev")}
                onClick={() => setIndex((i) => (i - 1 + items.length) % items.length)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-muted text-foreground"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden />
              </button>
              <span className="text-sm font-semibold tabular-nums text-muted-foreground">
                {index + 1} / {items.length}
              </span>
              <button
                type="button"
                aria-label={t("symbols:store.lightbox.next")}
                onClick={() => setIndex((i) => (i + 1) % items.length)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-muted text-foreground"
              >
                <ChevronRight className="h-5 w-5" aria-hidden />
              </button>
            </div>
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
