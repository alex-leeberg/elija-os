/**
 * tagIdentity — one place that answers "what is this category called, and what
 * does the child see?".
 *
 * A category is stored as a technical lowercase tag on the activity
 * (`"regulation & safe spaces"`). Three layers may rename it:
 *   1. the family's own `family_tag_settings` row (always wins),
 *   2. the shared standard in `tag_registry` (founder-curated),
 *   3. the technical tag itself, humanised.
 *
 * The child's screen additionally shortens the label (monotropism: few, short,
 * capitalised words) via `choiceCategoryLabel`, unless an explicit kid label
 * was typed.
 *
 * Pure + DB-free so the parent UI and the kid drawer can never disagree.
 */

import { choiceCategoryLabel } from "./childChoice";

export type TagIdentityRow = {
  /** Name shown to parents. */
  displayLabel?: string | null;
  /** Name shown to the child. */
  kidLabel?: string | null;
  lucideIcon?: string | null;
  /** Storage path of the child-facing category picture. */
  kidCoverPath?: string | null;
  /** May the category appear in the child's choice drawer? */
  kidVisible?: boolean | null;
};

export type TagIdentity = {
  tag: string;
  parentLabel: string;
  kidLabel: string;
  lucideIcon: string | null;
  kidCoverPath: string | null;
  kidVisible: boolean;
};

const clean = (value: string | null | undefined): string | null => {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length > 0 ? text : null;
};

export function normalizeTagName(tag: string): string {
  return tag.trim().toLowerCase();
}

/** "regulation & safe spaces" → "Regulation & Safe Spaces" (nothing dropped). */
export function humanizeTag(tag: string): string {
  const words = tag
    .replace(/[_/]+/g, " ")
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean);
  if (words.length === 0) return tag.trim();
  return words
    .map((word) => (word === "&" ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

export function resolveTagIdentity(
  tag: string,
  family?: TagIdentityRow | null,
  registry?: TagIdentityRow | null,
  options: { andWord?: string; maxKidWords?: number } = {},
): TagIdentity {
  const key = normalizeTagName(tag);
  const parentLabel =
    clean(family?.displayLabel) ?? clean(registry?.displayLabel) ?? humanizeTag(key);
  const explicitKid = clean(family?.kidLabel) ?? clean(registry?.kidLabel);
  const kidLabel =
    explicitKid ??
    choiceCategoryLabel(parentLabel, {
      ...(options.andWord ? { andWord: options.andWord } : {}),
      ...(options.maxKidWords ? { maxWords: options.maxKidWords } : {}),
    });

  const kidVisible =
    typeof family?.kidVisible === "boolean"
      ? family.kidVisible
      : typeof registry?.kidVisible === "boolean"
        ? registry.kidVisible
        : true;

  return {
    tag: key,
    parentLabel,
    kidLabel,
    lucideIcon: clean(family?.lucideIcon) ?? clean(registry?.lucideIcon),
    kidCoverPath: clean(family?.kidCoverPath) ?? clean(registry?.kidCoverPath),
    kidVisible,
  };
}

/** Build the whole lookup in one pass — used by every server read. */
export function resolveTagIdentities(
  tags: readonly string[],
  familyByTag: Record<string, TagIdentityRow> = {},
  registryByTag: Record<string, TagIdentityRow> = {},
  options: { andWord?: string; maxKidWords?: number } = {},
): Record<string, TagIdentity> {
  const out: Record<string, TagIdentity> = {};
  for (const raw of tags) {
    const key = normalizeTagName(raw);
    if (!key || out[key]) continue;
    out[key] = resolveTagIdentity(key, familyByTag[key] ?? null, registryByTag[key] ?? null, options);
  }
  return out;
}
