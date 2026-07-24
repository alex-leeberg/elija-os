/**
 * KidConceptImage — universal cropped-image wrapper for the Kid View.
 *
 * Applies the global 20% zoom (scale-[1.2] inside overflow-hidden) so
 * concept images fill more of the card on small mobile screens without
 * distorting the aspect ratio. Aspect / corner-radius / sizing belongs to
 * the parent container; this component just owns the crop.
 *
 * Falls back to the glyph if `src` is missing — same shape as the inline
 * <img>/<span> pairs that already exist throughout the kid planner.
 */
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type KidConceptImageProps = {
  src?: string;
  alt?: string;
  /** Glyph fallback when the image URL is missing. */
  fallback?: ReactNode;
  /** Container className — control size & rounding here. */
  className?: string;
  /** Optional rounding for the inner crop (defaults to inherit). */
  innerRoundedClassName?: string;
};

export function KidConceptImage({
  src,
  alt = "",
  fallback,
  className,
  innerRoundedClassName = "rounded-[inherit]",
}: KidConceptImageProps) {
  return (
    <div
      className={cn(
        "relative flex items-center justify-center overflow-hidden",
        className,
      )}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          draggable={false}
          onDragStart={(event) => event.preventDefault()}
          className={cn(
            "pointer-events-none h-full w-full select-none object-cover scale-[1.2] origin-center",
            innerRoundedClassName,
          )}
          style={{ pointerEvents: "none", userSelect: "none" }}
        />
      ) : (
        <span aria-hidden className="pointer-events-none select-none">
          {fallback}
        </span>
      )}
    </div>
  );
}
