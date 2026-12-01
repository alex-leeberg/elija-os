/**
 * subscriptionResolve.ts — a theme is subscribed, not copied.
 *
 * A family's active symbol set may belong to ANOTHER tenant (an official or
 * community theme). Nothing is cloned: the owner keeps curating the artwork and
 * every subscriber sees the current state. The only rows a subscriber owns are
 * *overrides* — one asset row per activity they deliberately changed, stored in
 * the same set id under their own `family_id`.
 *
 * Resolution per activity:
 *   own override -> owner artwork (matched by concept_key) -> glyph fallback
 *
 * Pure on purpose: this rule decides which image a child sees, so it is tested
 * rather than eyeballed.
 */

export type SymbolSetVisibility = "official" | "community" | "private";

export type SubscribableSet = {
  setId: string;
  ownerFamilyId: string;
  visibility: SymbolSetVisibility;
  moderationState?: string | null;
  isDeleted?: boolean | null;
};

/**
 * Can `callerFamilyId` subscribe to (activate without copying) this set?
 * Own sets are always usable; foreign sets only while shared and not archived.
 */
export function canSubscribeToSet(set: SubscribableSet, callerFamilyId: string): boolean {
  if (set.isDeleted) return false;
  if (set.ownerFamilyId === callerFamilyId) return true;
  if (set.visibility === "private") return false;
  return set.moderationState !== "archived";
}

/** True when the caller does not own the set and therefore only overrides it. */
export function isSubscription(set: SubscribableSet, callerFamilyId: string): boolean {
  return set.ownerFamilyId !== callerFamilyId;
}

/**
 * A subscribed theme can be withdrawn under the subscriber's feet: the author
 * archives it, moderation flags it away, or it gets deleted. Without a fallback
 * the family would silently lose every image, so resolution falls back to the
 * first usable official theme.
 */
export type ActiveSetChoice = {
  setId: string | null;
  /** True when the stored active set was unusable and a standard theme stepped in. */
  fellBack: boolean;
};

export function chooseActiveSet(input: {
  callerFamilyId: string;
  activeSet: SubscribableSet | null;
  /** Official themes, in store order; the first usable one wins as fallback. */
  officialSets: readonly SubscribableSet[];
}): ActiveSetChoice {
  const { activeSet, callerFamilyId, officialSets } = input;
  if (activeSet && canSubscribeToSet(activeSet, callerFamilyId)) {
    return { setId: activeSet.setId, fellBack: false };
  }
  const fallback = officialSets.find((set) => canSubscribeToSet(set, callerFamilyId));
  return { setId: fallback?.setId ?? null, fellBack: Boolean(fallback) };
}

export type AssetSource = "own" | "override" | "subscribed" | "otherTheme";

export type ResolvedMatrixAsset<T> = { row: T; source: AssetSource };

export type ResolveMatrixInput<T> = {
  /** The caller's activities: matrix rows are built per activity. */
  concepts: ReadonlyArray<{ id: string; conceptKey: string }>;
  /** Asset rows owned by the caller inside the active set, keyed by concept id. */
  ownAssetsByConceptId: ReadonlyMap<string, T>;
  /** Owner artwork of a subscribed set, keyed by canonical concept_key. */
  ownerAssetsByConceptKey?: ReadonlyMap<string, T> | null;
  /**
   * Last resort: artwork from the OTHER official themes, in store order
   * (own private themes → Klar). A picture from another
   * standard theme is always better for the child than a pictogram, so a gap
   * in the active theme never leaves an activity picture-less.
   */
  fallbackAssetsByConceptKey?: ReadonlyArray<ReadonlyMap<string, T>> | null;
};

/**
 * Builds `conceptId -> asset` for the active set. When `ownerAssetsByConceptKey`
 * is absent the set is the caller's own and every hit is plain `own`.
 */
export function resolveMatrix<T>(input: ResolveMatrixInput<T>): Map<string, ResolvedMatrixAsset<T>> {
  const subscribed = input.ownerAssetsByConceptKey ?? null;
  const fallbacks = input.fallbackAssetsByConceptKey ?? [];
  const out = new Map<string, ResolvedMatrixAsset<T>>();
  for (const concept of input.concepts) {
    const own = input.ownAssetsByConceptId.get(concept.id);
    if (own) {
      out.set(concept.id, { row: own, source: subscribed ? "override" : "own" });
      continue;
    }
    const inherited = subscribed?.get(concept.conceptKey);
    if (inherited) {
      out.set(concept.id, { row: inherited, source: "subscribed" });
      continue;
    }
    for (const map of fallbacks) {
      const other = map.get(concept.conceptKey);
      if (other) {
        out.set(concept.id, { row: other, source: "otherTheme" });
        break;
      }
    }
  }
  return out;
}


/**
 * Migration from the old "install = full copy" world.
 *
 * A copied row is *unedited* when it still points at the origin's storage path.
 * Those rows are dropped so the family inherits the live original; edited rows
 * survive as overrides on the origin set. Nothing is ever deleted from the
 * origin, and no edit is lost.
 */
export type CopiedAssetRow = {
  assetId: string;
  storagePath: string;
  /** Storage path of the origin row it was copied from, when known. */
  originStoragePath?: string | null;
};

export type SubscriptionMigrationPlan = {
  /** Rows to re-point at the origin set id, kept as the family's overrides. */
  keepAsOverride: string[];
  /** Rows that are byte-identical to the origin and can be dropped. */
  drop: string[];
};

export function planSubscriptionMigration(
  rows: readonly CopiedAssetRow[],
): SubscriptionMigrationPlan {
  const plan: SubscriptionMigrationPlan = { keepAsOverride: [], drop: [] };
  for (const row of rows) {
    if (row.originStoragePath && row.originStoragePath === row.storagePath) {
      plan.drop.push(row.assetId);
    } else {
      plan.keepAsOverride.push(row.assetId);
    }
  }
  return plan;
}
