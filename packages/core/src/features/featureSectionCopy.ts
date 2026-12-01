/**
 * featureSectionCopy — the /features page reads its own headlines from the CMS.
 *
 * Every heading on the features article used to be a shipped translation, so
 * the founder could not touch a single word without a deploy. Now each surface
 * names a CMS row (the page row for header/outro, the hub row for a section)
 * and falls back to the shipped text while nothing is written — an empty row is
 * a normal state, never an empty page.
 */

export type CmsCopySource = {
  heroHeadline?: string | null;
  heroSubheadline?: string | null;
} | null | undefined;

export type CmsCopyBlock = {
  slotKey?: string | null;
  label?: string | null;
  eyebrow?: string | null;
  contentMd?: string | null;
  isActive?: boolean;
};

function clean(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  return text.length > 0 ? text : null;
}

/** CMS headline when written, otherwise the shipped translation. */
export function resolveCopyHeadline(source: CmsCopySource, fallback: string): string {
  return clean(source?.heroHeadline) ?? fallback;
}

/** Optional lead paragraph: `null` means "render nothing extra". */
export function resolveCopyIntro(source: CmsCopySource, fallback?: string | null): string | null {
  return clean(source?.heroSubheadline) ?? clean(fallback);
}

/** Active block for one slot; inactive and empty blocks never render. */
export function findCopyBlock(
  blocks: CmsCopyBlock[] | null | undefined,
  slotKey: string,
): CmsCopyBlock | null {
  const match = (blocks ?? []).find(
    (block) => block.isActive !== false && clean(block.slotKey) === slotKey,
  );
  return match ?? null;
}

/**
 * A slot renders as `{ title, body }`: the block label is the heading, its
 * markdown the body. Falls back to the shipped heading, body stays optional.
 */
export function resolveSlotCopy(
  blocks: CmsCopyBlock[] | null | undefined,
  slotKey: string,
  fallbackTitle: string,
): { title: string; body: string | null } {
  const block = findCopyBlock(blocks, slotKey);
  return {
    title: clean(block?.label) ?? fallbackTitle,
    body: clean(block?.contentMd),
  };
}

/** Small functional category above a section's marketing headline. */
export function resolveSlotEyebrow(
  blocks: CmsCopyBlock[] | null | undefined,
  slotKey: string,
  fallback: string,
): string {
  return clean(findCopyBlock(blocks, slotKey)?.eyebrow) ?? fallback;
}

/** Slot key for the per-hub section copy inside the features page row. */
export function featureSectionSlotKey(hubSlug: string): string {
  return `section.${hubSlug}`;
}
