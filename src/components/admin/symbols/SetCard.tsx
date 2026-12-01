/**
 * SetCard.tsx — one entry in the Theme Store catalog.
 *
 * App-Store feel: borderless elevated card tinted by its origin tier (Official
 * blue and glossy, Community green, Private quiet slate), 4-up preview tiles,
 * semantic tier badge, meta as pills. The card is the tap target.
 */

import { Flag } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Pill } from "./ui/Pill";
import { TierSurface, tierSurface } from "./ui/TierSurface";
import { VisibilityBadge } from "./ui/VisibilityBadge";
import { cn } from "@/lib/utils";

export type StoreSet = {
  id: string;
  name: string;
  description: string | null;
  designPrompt: string | null;
  /** Render style: drawn AAC symbol (default) or photograph. */
  designType?: "vector" | "photo" | null;
  /** Per-set override replacing the generation guardrails. */
  hardConstraints?: string | null;

  visibility: "official" | "community" | "private";
  contentType: "ai_based" | "personal_photo";
  moderationState: "clean" | "flagged" | "archived";
  /** Sharing tier this set was installed from, if any (immutable provenance). */
  originVisibility?: "official" | "community" | "private" | null;
  /** Set when this copy came from the Theme Store. */
  installedAt?: string | null;
  flagCount: number;
  coverageCount: number;
  ownedByMe: boolean;
  /** Subscribed theme: curated elsewhere, updates arrive automatically. */
  subscribed?: boolean;
  /** Images this family replaced inside a subscribed theme. */
  overrideCount?: number;
  isActive?: boolean;
  previewAssets: Array<{
    id: string;
    signedUrl: string | null;
    altText: string;
    label?: string | null;
  }>;
};

export function SetCard({
  set,
  totalConcepts,
  onOpen,
}: {
  set: StoreSet;
  totalConcepts: number;
  onOpen: (set: StoreSet) => void;
}) {
  const { t } = useTranslation(["symbols"]);
  const tier = tierSurface(set.visibility);

  return (
    <TierSurface
      tier={set.visibility}
      as="button"
      interactive
      // @ts-expect-error -- polymorphic button props
      type="button"
      onClick={() => onOpen(set)}
      className={cn(
        "w-full p-4 text-left transition-transform duration-150 ease-out active:scale-[0.985]",
        set.isActive && "ring-2 ring-primary/60",
      )}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[17px] font-bold tracking-tight">{set.name}</h3>
          <p className={cn("mt-0.5 line-clamp-2 text-sm", tier.muted)}>
            {set.description || t("symbols:store.noDescription")}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <VisibilityBadge visibility={set.visibility} />
          {set.moderationState === "flagged" || set.flagCount > 0 ? (
            <Pill tone="destructive" size="sm">
              <Flag className="h-3 w-3" aria-hidden />
              {set.flagCount}
            </Pill>
          ) : null}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {set.previewAssets.length
          ? set.previewAssets.slice(0, 4).map((asset) => (
              <div
                key={asset.id}
                className={cn(
                  "aspect-square overflow-hidden rounded-2xl ring-1 ring-white/50",
                  tier.inset,
                )}
              >
                {asset.signedUrl ? (
                  <img
                    src={asset.signedUrl}
                    alt={asset.altText}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </div>
            ))
          : [0, 1, 2, 3].map((i) => (
              <div key={i} className={cn("aspect-square rounded-2xl", tier.inset)} />
            ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Pill tone="neutral" size="sm" className={cn(tier.inset, tier.muted)}>
          {set.coverageCount}
          {set.ownedByMe && totalConcepts > 0 ? `/${totalConcepts}` : ""}{" "}
          {t("symbols:store.mapped")}
        </Pill>
        {set.isActive ? (
          <Pill tone="primary" size="sm" active>
            {t("symbols:store.active")}
          </Pill>
        ) : null}
        <Pill tone="neutral" size="sm" className={cn(tier.inset, tier.muted)}>
          {t(`symbols:store.style.${set.designType === "photo" ? "photo" : "vector"}`)}
        </Pill>
        {set.contentType === "personal_photo" ? (
          <Pill tone="warning" size="sm">
            {t("symbols:store.personalPhotos")}
          </Pill>
        ) : null}

        {/* Official themes are simply official — never "from the community",
            even when the founder shared them out of their own account. */}
        {!set.ownedByMe && set.visibility !== "official" ? (
          <Pill tone="success" size="sm">
            {t("symbols:store.fromCommunity")}
          </Pill>
        ) : null}
      </div>
    </TierSurface>
  );
}
