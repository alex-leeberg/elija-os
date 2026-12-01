/**
 * tenantOwner.server.ts — resolve the auth email of a tenant's owner and
 * decide whether that tenant may use the WORKSPACE-LEVEL Google connections.
 *
 * Why this exists: the Calendar and Drive connectors authenticate as the
 * workspace owner (the founder), so any tenant calling them reads the
 * FOUNDER'S primary calendar / Drive. That is a cross-tenant leak, and it does
 * not come from tenant cloning — the snapshot manifest never copies
 * integration state. Until per-app-user OAuth exists, only founder-owned
 * tenants may touch the shared connection.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { mayUseSharedGoogleConnection } from "@elija-os/core/auth/sharedConnectorPolicy";

const TTL_MS = 5 * 60_000;
const cache = new Map<string, { allowed: boolean; expiresAt: number }>();

export async function getTenantOwnerEmail(familyId: string): Promise<string | null> {
  const { data: family } = await supabaseAdmin
    .from("families")
    .select("created_by")
    .eq("id", familyId)
    .maybeSingle();
  const ownerId = family?.created_by as string | null | undefined;
  if (!ownerId) return null;

  const { data } = await supabaseAdmin.auth.admin.getUserById(ownerId);
  return data?.user?.email ?? null;
}

/** True only when this tenant is owned by a founder. Cached for 5 minutes. */
export async function familyMayUseSharedGoogle(familyId: string): Promise<boolean> {
  const hit = cache.get(familyId);
  if (hit && hit.expiresAt > Date.now()) return hit.allowed;

  let allowed = false;
  try {
    allowed = mayUseSharedGoogleConnection({ ownerEmail: await getTenantOwnerEmail(familyId) });
  } catch (error) {
    // Fail CLOSED: a lookup failure must not expose the founder's data.
    console.error("[tenant-owner] shared-google gate lookup failed", error);
    allowed = false;
  }
  cache.set(familyId, { allowed, expiresAt: Date.now() + TTL_MS });
  return allowed;
}
