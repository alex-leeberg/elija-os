/**
 * Pure tenant-selection logic.
 *
 * A user can hold roles in several families (the PO holds one in each Golden
 * Tenant). `profiles.active_family_id` records which tenant they are working
 * in; this resolves that preference against the memberships that actually
 * exist, so a stale or revoked preference degrades to a valid tenant instead
 * of a hard failure.
 */
export type Membership = { family_id: string; role: string };

export function resolveActiveMembership(
  memberships: readonly Membership[],
  activeFamilyId: string | null | undefined,
  contentByFamily?: ReadonlyMap<string, number>,
): Membership | null {
  if (memberships.length === 0) return null;
  if (activeFamilyId) {
    const match = memberships.find((m) => m.family_id === activeFamilyId);
    if (match) return match;
  }
  // No valid preference: a family with real content beats an empty shell, so
  // a leftover phantom tenant can never hide the real family. Ties keep order.
  if (contentByFamily && memberships.length > 1) {
    let best = memberships[0]!;
    for (const m of memberships) {
      if ((contentByFamily.get(m.family_id) ?? 0) > (contentByFamily.get(best.family_id) ?? 0)) best = m;
    }
    return best;
  }
  return memberships[0] ?? null;
}

/** True when the switcher UI is worth showing at all. */
export function canSwitchTenant(memberships: readonly Membership[]): boolean {
  return new Set(memberships.map((m) => m.family_id)).size > 1;
}
