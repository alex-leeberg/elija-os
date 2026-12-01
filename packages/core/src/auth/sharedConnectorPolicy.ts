/**
 * sharedConnectorPolicy.ts — who may use the WORKSPACE-LEVEL Google
 * connections (Calendar + Drive).
 *
 * Both connectors authenticate as the workspace owner (the founder), so every
 * tenant that calls them reads the FOUNDER'S primary calendar and Drive. That
 * is a live cross-tenant data leak, and it is not caused by tenant cloning —
 * the snapshot manifest never copies integration state.
 *
 * Until per-app-user OAuth exists, the shared connection is usable ONLY by a
 * tenant whose owner is a founder. Every other tenant gets an inert
 * integration (empty calendar, no Drive polling).
 */
import { isFounderEmail, type RoleTier } from "./roleTiers";

export type SharedConnectorInput = {
  /** Auth email of the tenant's owner (`families.created_by` → auth user). */
  ownerEmail: string | null | undefined;
  /** Optional override for tests / additional founders. */
  founderEmails?: readonly string[];
};

/** True only for founder-owned tenants. */
export function mayUseSharedGoogleConnection(input: SharedConnectorInput): boolean {
  return input.founderEmails
    ? isFounderEmail(input.ownerEmail, input.founderEmails)
    : isFounderEmail(input.ownerEmail);
}

/** Convenience overload for call sites that already resolved a tier. */
export function mayUseSharedGoogleConnectionForTier(tier: RoleTier): boolean {
  return tier === "founder";
}
