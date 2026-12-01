/**
 * UniversalIcon — single source of truth for rendering "the icon for this thing".
 *
 * Two discriminated kinds:
 *   - "concept": activity concept image (resolved via useConceptImageMap →
 *     AdminSymbolMatrixContext when wrapped, falling back to the offline snapshot).
 *   - "routine": Lucide icon by name (allowlisted), with a glyph/text fallback
 *     for legacy emoji rows.
 *
 * Use this everywhere a row/card needs an icon. Never inline `<img>`,
 * `<TagOrSymbolIcon>`, or `<ConceptIcon>` directly in feature code — go
 * through this primitive so future renderers (kid view, library, drawers)
 * stay in lockstep.
 */
import { ConceptIcon } from "@/components/admin/ConceptIcon";
import { TagOrSymbolIcon } from "@/components/admin/LucideDynamicIcon";
import type { PlannerQueueItem } from "@/types/elija";
import { cn } from "@/lib/utils";
import { BearBrandMark } from "@/components/branding/BearBrandMark";
import type { ReactNode } from "react";

type Size = "sm" | "md" | "lg";

const ROUTINE_BOX: Record<Size, string> = {
  sm: "h-9 w-9 rounded-lg",
  md: "h-12 w-12 rounded-lg",
  lg: "h-14 w-14 rounded-2xl",
};
const ROUTINE_ICON: Record<Size, string> = {
  sm: "h-5 w-5",
  md: "h-7 w-7",
  lg: "h-8 w-8",
};
const ROUTINE_GLYPH: Record<Size, string> = {
  sm: "text-base",
  md: "text-2xl",
  lg: "text-3xl",
};

export type UniversalIconSource =
  | { kind: "concept"; conceptId: string; fallbackGlyph?: string | null }
  | { kind: "routine"; symbol: string | null | undefined; fallbackGlyph?: string | null };

export type UniversalIconProps = {
  source: UniversalIconSource;
  size?: Size;
  className?: string;
  /** Forwarded to ConceptIcon — opt-in aggressive `scale-125 object-cover`
   *  crop for Parent/Admin item-card surfaces. No-op for routine (Lucide). */
  crop?: boolean;
  /** Optional surface-owned fallback for a missing or failed concept image. */
  fallback?: ReactNode;
  /** A resolved Talker picture; the central primitive owns image rendering. */
  imageUrl?: string | null;
  alt?: string;
};

export function UniversalIcon({ source, size = "md", className, crop = false, fallback, imageUrl, alt = "" }: UniversalIconProps) {
  if (imageUrl) return <img src={imageUrl} alt={alt} decoding="async" className={cn("object-cover", ROUTINE_BOX[size], className)} />;
  const marker = source.kind === "routine" ? source.symbol : source.fallbackGlyph;
  if (marker === "__ELIJA_BEAR__" || marker === "🐻") {
    const brandSize = size === "sm" ? 32 : size === "md" ? 44 : 56;
    return <BearBrandMark size={brandSize} shape="squircle" outlined className={className} />;
  }
  if (source.kind === "concept") {
    return (
      <ConceptIcon
        conceptId={source.conceptId}
        fallbackGlyph={source.fallbackGlyph ?? undefined}
        size={size}
        className={className}
        crop={crop}
        fallback={fallback}
      />
    );
  }
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center bg-current/10 leading-none",
        ROUTINE_BOX[size],
        className,
      )}
    >
      <TagOrSymbolIcon
        name={source.symbol ?? undefined}
        fallbackGlyph={source.fallbackGlyph ?? source.symbol ?? undefined}
        className={ROUTINE_ICON[size]}
        glyphClassName={ROUTINE_GLYPH[size]}
      />
    </div>
  );
}

/** Derive the icon source for a planner row (routine vs activity). */
export function universalSourceFromPlannerItem(
  item: Pick<PlannerQueueItem, "isRoutine" | "symbol" | "conceptId">,
): UniversalIconSource {
  if (item.isRoutine) {
    return { kind: "routine", symbol: item.symbol ?? null, fallbackGlyph: item.symbol ?? null };
  }
  return { kind: "concept", conceptId: item.conceptId, fallbackGlyph: item.symbol ?? null };
}
