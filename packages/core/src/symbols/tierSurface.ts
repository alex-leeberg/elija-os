/**
 * tierSurface — maps a Theme Store set tier to its surface styling.
 *
 * Pure string mapping so the catalog card and the set drawer header can never
 * drift apart. All values reference `--tier-*` tokens defined in styles.css;
 * no hardcoded colors.
 *
 * NOTE: these class strings are compiled by Tailwind only because
 * `src/styles.css` declares `@source "../packages/core/src"`. Do not remove it.
 */

export type SetTier = "official" | "community" | "private";

export type TierSurface = {
  /** Card / header background, ring and elevation. */
  surface: string;
  /** Muted text color that stays legible on the tinted surface. */
  muted: string;
  /** Inner layer for tiles and pills sitting on top of the tint. */
  inset: string;
  /** True for the curated tier that gets the extra glossy treatment. */
  glossy: boolean;
};

const OFFICIAL: TierSurface = {
  surface:
    "bg-[linear-gradient(180deg,var(--tier-official-top),var(--tier-official))] ring-1 ring-inset ring-white/45 shadow-[0_1px_0_0_rgb(255_255_255/0.65)_inset,0_14px_38px_-16px_var(--tier-official-glow)]",
  muted: "text-[var(--tier-official-muted)]",
  inset: "bg-white/70",
  glossy: true,
};

const COMMUNITY: TierSurface = {
  surface:
    "bg-[linear-gradient(180deg,var(--tier-community-top),var(--tier-community))] ring-1 ring-inset ring-white/35 shadow-[0_1px_0_0_rgb(255_255_255/0.55)_inset,0_12px_30px_-18px_var(--tier-community-glow)]",
  muted: "text-[var(--tier-community-muted)]",
  inset: "bg-white/70",
  glossy: false,
};

const PRIVATE: TierSurface = {
  surface:
    "bg-[var(--tier-private)] ring-1 ring-inset ring-black/[0.05] shadow-[0_1px_0_0_rgb(255_255_255/0.5)_inset,0_10px_24px_-20px_var(--tier-private-glow)]",
  muted: "text-[var(--tier-private-muted)]",
  inset: "bg-white/65",
  glossy: false,
};

export function tierSurface(tier: SetTier | string | null | undefined): TierSurface {
  if (tier === "official") return OFFICIAL;
  if (tier === "community") return COMMUNITY;
  return PRIVATE;
}
