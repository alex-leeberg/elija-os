/**
 * diversePreviews — picks preview artwork for the Theme Store hero strip so it
 * reads like a marketplace instead of "4 icons from one set".
 *
 * Pure selection over data the Plan Hub already has: one preview per distinct
 * set first (active set leads, then official/system, then recency), topped up
 * round-robin only when there aren't enough sets to fill the strip.
 */

export type PreviewAsset = {
  id: string;
  conceptId: string;
  label: string;
  signedUrl: string | null;
  altText?: string | null;
};

export type PreviewSet = {
  id: string;
  name: string;
  isActive?: boolean;
  isSystem?: boolean;
  visibility?: string;
  updatedAt?: string | null;
  previewAssets?: PreviewAsset[] | null;
};

export type DiversePreviewTile = {
  key: string;
  setId: string;
  setName: string;
  url: string;
  label: string;
};

function rank(set: PreviewSet): number {
  if (set.isActive) return 0;
  if (set.visibility === "official" || set.isSystem) return 1;
  if (set.visibility === "community") return 2;
  return 3;
}

/** Up to `limit` tiles, maximally spread across the available symbol sets. */
export function pickDiverseSetPreviews(
  sets: PreviewSet[] | null | undefined,
  limit = 4,
): DiversePreviewTile[] {
  if (!sets?.length || limit <= 0) return [];

  const ordered = [...sets].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    return (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");
  });

  // Per-set queues of usable artwork, in the order the server returned them.
  const queues = ordered.map((set) => ({
    set,
    assets: (set.previewAssets ?? []).filter(
      (asset): asset is PreviewAsset & { signedUrl: string } => !!asset.signedUrl,
    ),
  }));

  const tiles: DiversePreviewTile[] = [];
  const seenUrls = new Set<string>();
  let round = 0;

  // Round 0 takes one per set (the variety pass); later rounds top up.
  while (tiles.length < limit) {
    let progressed = false;
    for (const queue of queues) {
      if (tiles.length >= limit) break;
      const asset = queue.assets[round];
      if (!asset) continue;
      progressed = true;
      if (seenUrls.has(asset.signedUrl)) continue;
      seenUrls.add(asset.signedUrl);
      tiles.push({
        key: asset.id,
        setId: queue.set.id,
        setName: queue.set.name,
        url: asset.signedUrl,
        label: asset.altText?.trim() || asset.label,
      });
    }
    if (!progressed) break;
    round += 1;
  }

  return tiles;
}
