/**
 * publishProjection.ts — what exactly leaves the tenant when a set is shared?
 *
 * `symbol_assets.activity_concept_id` points at `activity_concepts`, which is
 * family-scoped. Family A's "Augsburg Krankenhaus" concept id is meaningless
 * to Family B, and its LABEL is private information (a hospital, a school, a
 * therapist's name). So a shared set is never a row copy — it is a projection
 * onto the canonical vocabulary (`concept_registry`).
 *
 * Rules:
 *   - Only assets whose `conceptKey` exists in the canonical registry are
 *     published. Everything else is withheld.
 *   - Nothing is deleted or rewritten in the owner's private set; withholding
 *     happens at read time on the community side.
 *   - Personal photos are withheld too, as a second lock behind the publish
 *     gate.
 */

export type ProjectableAsset = {
  assetId: string;
  conceptKey: string;
  /** Owner-side label — private, used only to tell the owner what stays home. */
  label: string;
  storagePath: string;
  altText: string;
  contentType: "ai_based" | "personal_photo";
};

export type SharedAsset = {
  assetId: string;
  conceptKey: string;
  storagePath: string;
  altText: string;
};

export type WithheldAsset = {
  assetId: string;
  conceptKey: string;
  label: string;
  reason: "not-canonical" | "personal-photo" | "retired";
};

export type ProjectionResult = {
  shared: SharedAsset[];
  withheld: WithheldAsset[];
};

export function projectSetForCommunity(
  assets: readonly ProjectableAsset[],
  registryKeys: readonly string[] | ReadonlySet<string>,
  /**
   * Keys that WERE standard and were taken back. They are withheld like any
   * non-canonical key, but the owner deserves the honest reason.
   */
  retiredKeys: readonly string[] | ReadonlySet<string> = [],
): ProjectionResult {
  const canonical = registryKeys instanceof Set ? registryKeys : new Set(registryKeys);
  const retired = retiredKeys instanceof Set ? retiredKeys : new Set(retiredKeys);
  const shared: SharedAsset[] = [];
  const withheld: WithheldAsset[] = [];

  for (const asset of assets) {
    if (asset.contentType === "personal_photo") {
      withheld.push({
        assetId: asset.assetId,
        conceptKey: asset.conceptKey,
        label: asset.label,
        reason: "personal-photo",
      });
      continue;
    }
    if (!canonical.has(asset.conceptKey)) {
      withheld.push({
        assetId: asset.assetId,
        conceptKey: asset.conceptKey,
        label: asset.label,
        reason: retired.has(asset.conceptKey) ? "retired" : "not-canonical",
      });
      continue;
    }
    shared.push({
      assetId: asset.assetId,
      conceptKey: asset.conceptKey,
      storagePath: asset.storagePath,
      altText: asset.altText,
    });
  }

  return { shared, withheld };
}

/**
 * Install side: bind a foreign set's assets to the CALLER's own concept rows
 * via `concept_key`. Unmatched keys simply have no image and fall back to the
 * existing glyph.
 */
export function resolveInstallMapping(
  shared: readonly SharedAsset[],
  callerConcepts: readonly { id: string; conceptKey: string }[],
): Array<{ activityConceptId: string; storagePath: string; altText: string }> {
  const byKey = new Map(callerConcepts.map((c) => [c.conceptKey, c.id]));
  const out: Array<{ activityConceptId: string; storagePath: string; altText: string }> = [];
  for (const asset of shared) {
    const id = byKey.get(asset.conceptKey);
    if (!id) continue;
    out.push({ activityConceptId: id, storagePath: asset.storagePath, altText: asset.altText });
  }
  return out;
}
