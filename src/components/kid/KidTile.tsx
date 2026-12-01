/**
 * KidTile — THE tile on the child's screen.
 *
 * Veto ("Was möchtest du machen?") and Talker ("Was möchtest du sagen?") are
 * one surface for the child, so they use one tile: big square picture on top,
 * one short word underneath, same corners, same focus ring, same tap feel.
 * Differences are properties, never a second design:
 *
 *   - `collageUrls`  a category shows what lives behind it
 *   - `locked`       a place that exists but is not filled yet
 *   - `speaking`     this sentence is being spoken right now
 *   - `selected`     this answer is logged right now (green tick, stays until
 *                    it is tapped again — that is how several answers to one
 *                    question stay visible)
 *   - `dimmed`       another tile is speaking, so this one steps back
 *   - `pictureKnown` false while we do not yet know whether a picture exists —
 *                    we then show a calm empty area instead of a glyph that
 *                    would be replaced a moment later (no flicker, ever)
 *   - `count`        how many tiles are on screen ⇒ size, never style
 */
import { Check, Loader2, Lock, Volume2, VolumeX } from "lucide-react";

import { KidCategoryCollage } from "./KidCategoryCollage";
import { KidConceptImage } from "./KidConceptImage";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { tileLabelClass } from "@elija-os/core/kid/tileDensity";
import { cn } from "@/lib/utils";
import { AsyncButton } from "@/components/ui/async-button";
import { LocalizedLabel } from "@/components/i18n/LocalizedLabel";

export type KidTileProps = {
  label: string;
  /** How many tiles the current level shows — decides the size only. */
  count: number;
  /** Parents chose small tiles for this category: count-based shrinking applies. */
  compact?: boolean;
  imageUrl?: string | null;
  collageUrls?: readonly string[];
  /** Pictogram fallback, used only once we know there is no picture. */
  symbolKey?: string;
  glyph?: string;
  /** False ⇒ picture lookup still running: stay empty, do not show a glyph. */
  pictureKnown?: boolean;
  locked?: boolean;
  disabled?: boolean;
  speaking?: boolean;
  /** Tapped, sound not started yet (clip loading): calm spinner, so the tap is never invisible. */
  loading?: boolean;
  /** Logged answer: a green tick that survives, unlike `speaking`. */
  selected?: boolean;
  dimmed?: boolean;
  /** A sentence is being spoken somewhere: nothing reacts, including this tile. */
  busy?: boolean;
  /** The sentence did not come out — a calm mark, so the child taps again. */
  failed?: boolean;
  onClick: () => void | Promise<unknown>;
  className?: string;
  /** "talker" = a sentence the child says: same dark tile as activities (no speech chip); long sentences stop after two lines with a fade (text is for parents). */
  variant?: "activity" | "talker";
  /** Small corner sign, e.g. hourglass / moon for a promised wish. */
  badge?: import("react").ReactNode;
};

export function KidTile({
  label,
  count,
  compact = false,
  imageUrl,
  collageUrls,
  symbolKey,
  glyph,
  pictureKnown = true,
  locked,
  disabled,
  speaking,
  loading,
  selected,
  dimmed,
  busy,
  failed,
  onClick,
  className,
  variant = "activity",
  badge,
}: KidTileProps) {
  const talker = variant === "talker";
  const hasCollage = Boolean(collageUrls && collageUrls.length > 1);
  const pictureArea = "aspect-square w-full rounded-2xl bg-elija-void";
  const inert = Boolean(locked || disabled || busy);

  return (
    <AsyncButton
      type="button"
      onClick={inert ? undefined : onClick}
      disabled={inert}
      preserveChildrenWhilePending
      aria-disabled={locked ? true : undefined}
      className={cn(
        /* h-auto / whitespace-normal undo the shared button's fixed
           height and icon sizing — a picture card grows with its picture. */
        "group relative flex h-auto w-full flex-col items-center justify-start gap-2 whitespace-normal rounded-3xl border p-3 text-center text-base font-normal transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-safe/70 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
        locked
          ? "border-dashed border-elija-line bg-elija-panel/40 opacity-40"
          : "border-elija-line bg-elija-panel text-elija-foreground shadow-[0_10px_30px_-18px_rgba(0,0,0,0.55)] hover:bg-elija-panel",
        speaking && "border-elija-safe ring-4 ring-elija-safe/80",
        loading && !speaking && "border-elija-safe/70 ring-4 ring-elija-safe/40 motion-safe:animate-pulse",
        selected && !speaking && "border-elija-safe ring-4 ring-elija-safe/70",
        failed && !speaking && "border-elija-timer/70 ring-2 ring-elija-timer/40",
        dimmed && "pointer-events-none opacity-30",
        /* Busy but highlighted stays fully visible — it is the tile that speaks. */
        disabled && !dimmed && !speaking && "opacity-50",
        className,
      )}
    >
      {/* Chosen answers keep a green tick, so several answers to one question
          are visible at once — the tile is a switch, not a one-shot button. */}
      {loading && !speaking ? (
        <span aria-hidden className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-elija-void/80 shadow-md">
            <Loader2 className="h-8 w-8 animate-spin text-elija-safe" />
          </span>
        </span>
      ) : null}
      {badge && !selected ? (
        <span aria-hidden className="absolute left-2 top-2 z-10">{badge}</span>
      ) : null}
      {selected ? (
        <span className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-elija-safe text-elija-void shadow-md">
          <Check className="h-5 w-5 stroke-[3]" aria-hidden />
        </span>
      ) : null}

      {hasCollage ? (
        <KidCategoryCollage urls={[...(collageUrls ?? [])]} alt={label} />
      ) : imageUrl ? (
        <span data-kid-tile-picture className="block"><KidConceptImage src={imageUrl} alt={label} className={pictureArea} /></span>
      ) : pictureKnown ? (
        <div data-kid-tile-picture className={cn(pictureArea, "flex items-center justify-center overflow-hidden")}>
          {symbolKey ? (
            <UniversalIcon
              source={{ kind: "routine", symbol: symbolKey, fallbackGlyph: glyph ?? "🧩" }}
              size="lg"
              className="h-16 w-16 rounded-2xl text-elija-foreground sm:h-20 sm:w-20 [&_svg]:h-10 [&_svg]:w-10"
            />
          ) : (
            <span aria-hidden className="text-6xl leading-none">
              {glyph ?? "🧩"}
            </span>
          )}
        </div>
      ) : (
        /* Picture lookup still running: a quiet surface, never a glyph that
           would be swapped for a picture a moment later. */
        <div className={cn(pictureArea, "animate-pulse bg-elija-line/35")} aria-hidden />
      )}

      <span
        className={cn(
          "flex w-full items-center justify-center gap-1 break-words font-semibold leading-tight text-elija-foreground",
          tileLabelClass(count, compact),
        )}
      >
        {locked ? <Lock className="h-4 w-4 shrink-0" aria-hidden /> : null}
        {speaking ? <Volume2 className="h-5 w-5 shrink-0 text-elija-safe" aria-hidden /> : null}
        {failed && !speaking ? (
          <VolumeX className="h-5 w-5 shrink-0 text-elija-timer/80" aria-hidden />
        ) : null}
        {talker ? (
          <span className="talker-label-clamp min-w-0">
            <LocalizedLabel id={null} text={label} />
          </span>
        ) : (
          <LocalizedLabel id={null} text={label} />
        )}

      </span>
    </AsyncButton>
  );
}
