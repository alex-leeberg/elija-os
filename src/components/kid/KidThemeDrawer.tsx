/**
 * KidThemeDrawer — "Ich möchte andere Bilder."
 *
 * Same design rules as KidChoiceDrawer: picture first, one short word below,
 * no counters, no colour-only meaning, always escapable by swiping down. Only
 * themes that can paint today's plan reach this list (server-side coverage
 * gate), so the child can never land in an empty world.
 */
import { useTranslation } from "react-i18next";
import { Check, X } from "lucide-react";

import { KidConceptImage } from "@/components/kid/KidConceptImage";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { TALK_NAV_BUTTON } from "./talkDrawerStyle";
import { useSymbolImageVariant } from "@/lib/symbols/useSymbolImageVariant";
import { cn } from "@/lib/utils";

export type KidThemeTile = {
  setId: string;
  name: string;
  isActive: boolean;
  sampleStoragePath: string | null;
};

function ThemeTile({
  tile,
  disabled,
  onPick,
}: {
  tile: KidThemeTile;
  disabled?: boolean;
  onPick: () => void;
}) {
  const sharp = useSymbolImageVariant(tile.sampleStoragePath, 220);
  const imageLoading = Boolean(tile.sampleStoragePath) && !sharp;
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-pressed={tile.isActive}
      className={cn(
        "glass-kid relative flex min-h-[44px] flex-col items-center gap-2 rounded-[28px] border p-3 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70 disabled:opacity-60",
        tile.isActive
          ? "border-elija-safe bg-elija-safe/25 ring-4 ring-elija-safe/70"
          : "border-elija-line/70",
      )}
    >
      <span className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[22px] text-[3rem] leading-none">
        {imageLoading ? (
          <span className="h-full w-full animate-pulse rounded-[22px] bg-elija-line/35" aria-hidden />
        ) : (
          <KidConceptImage
            src={sharp ?? undefined}
            fallback="🎨"
            className="h-full w-full rounded-[22px]"
            innerRoundedClassName="rounded-[22px]"
          />
        )}
        {tile.isActive ? (
          <span className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-elija-safe text-elija-panel md:h-12 md:w-12">
            <Check className="h-5 w-5 md:h-8 md:w-8" strokeWidth={3} />
          </span>
        ) : null}
      </span>
      <span className="text-base font-semibold text-elija-foreground">{tile.name}</span>
    </button>
  );
}

export default function KidThemeDrawer({
  open,
  onOpenChange,
  tiles,
  loading,
  busy,
  pendingSetId,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tiles: KidThemeTile[];
  loading?: boolean;
  busy?: boolean;
  /** Tile the child just tapped — stays highlighted while the switch runs. */
  pendingSetId?: string | null;
  onPick: (setId: string) => void | Promise<void>;
}) {
  const { t } = useTranslation(["live"]);
  return (
    <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <DrawerContent
        aria-busy={busy || loading ? true : undefined}
        overlayClassName="z-[200] bg-transparent"
        className="z-[201] max-h-[85dvh] overflow-hidden border-elija-line/70 bg-elija-void/40 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] backdrop-blur-xl"
      >
        {/* Indeterminate bar: the child sees that something is happening,
            without a number that would need explaining. */}
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5 overflow-hidden rounded-t-[inherit]"
        >
          {busy ? (
            <>
              <span className="sr-only">
                {t("live:kidTheme.switching", { defaultValue: "Bilder werden gewechselt …" })}
              </span>
              <span className="block h-full w-1/3 animate-[kid-theme-sweep_1.1s_ease-in-out_infinite] rounded-full bg-elija-safe" />
            </>
          ) : null}
        </div>
        <div className="relative flex shrink-0 items-center justify-center pt-2">
          <DrawerTitle className="px-16 text-center text-xl font-semibold text-elija-foreground">
            {t("live:kidTheme.title", { defaultValue: "Andere Bilder" })}
          </DrawerTitle>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={t("live:talk.close", { defaultValue: "Schließen" })}
            className={`${TALK_NAV_BUTTON} absolute right-0 top-1/2 -translate-y-1/2`}
          >
            <X className="h-9 w-9" strokeWidth={2.75} />
          </button>
        </div>
        <div className="mt-4 min-h-0 overflow-y-auto overscroll-contain px-1 pb-1">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
            {loading
              ? Array.from({ length: Math.max(tiles.length, 4) }, (_, index) => (
                  <div
                    key={`theme-skeleton-${index}`}
                    className="glass-kid flex flex-col gap-2 rounded-[28px] border border-elija-line/70 p-3"
                    aria-hidden
                  >
                    <span className="aspect-square w-full animate-pulse rounded-[22px] bg-elija-line/35" />
                    <span className="mx-auto h-6 w-2/3 animate-pulse rounded-full bg-elija-line/35" />
                  </div>
                ))
              : tiles.map((tile) => (
                  <ThemeTile
                    key={tile.setId}
                    tile={
                      pendingSetId === tile.setId ? { ...tile, isActive: true } : tile
                    }
                    disabled={busy}
                    onPick={() => void onPick(tile.setId)}
                  />
                ))}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

