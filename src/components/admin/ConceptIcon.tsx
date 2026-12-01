import { useConceptImageMap } from "@/lib/symbols/useConceptImageMap";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ImageOff } from "lucide-react";

type Size = "sm" | "md" | "lg";

const SIZE_CLASSES: Record<Size, string> = {
  sm: "h-9 w-9 text-base rounded-lg",
  md: "h-12 w-12 text-2xl rounded-lg",
  lg: "h-14 w-14 text-2xl rounded-2xl",
};

/**
 * Single source of truth for rendering a concept's symbol image (or glyph
 * fallback) anywhere in the admin surface. Reads `useConceptImageMap()`
 * which itself layers AdminSymbolMatrixContext (when present) over the
 * offline snapshot — no per-page fetch logic.
 */
export function ConceptIcon({
  conceptId,
  fallbackGlyph,
  size = "md",
  className,
  crop = false,
  fallback,
}: {
  conceptId: string;
  fallbackGlyph?: string;
  size?: Size;
  className?: string;
  /** Surface-specific final fallback. The shared glyph/ImageOff behavior stays
   *  unchanged unless a caller explicitly supplies one. */
  fallback?: ReactNode;
  /** When true, the inner image renders `scale-125 object-cover` to force
   *  baked-in white borders outside the viewing area. Opt-in only — default
   *  `object-contain` keeps admin grids / chips intact. */
  crop?: boolean;
}) {
  const map = useConceptImageMap();
  const url = map.get(conceptId);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageUrl = url && url !== failedUrl ? url : null;
  useEffect(() => {
    if (url !== failedUrl) setFailedUrl(null);
  }, [failedUrl, url]);
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden bg-secondary leading-none text-secondary-foreground",
        SIZE_CLASSES[size],
        className,
      )}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          draggable={false}
          className={cn(
            "pointer-events-none h-full w-full select-none",
            crop ? "scale-125 object-cover" : "object-contain",
          )}
          onError={() => setFailedUrl(imageUrl)}
        />
      ) : (
        fallback ?? (fallbackGlyph ? (
          <span aria-hidden className="pointer-events-none select-none">{fallbackGlyph}</span>
        ) : (
          <ImageOff aria-hidden="true" className="h-1/2 w-1/2 text-muted-foreground" />
        ))
      )}
    </div>
  );
}
