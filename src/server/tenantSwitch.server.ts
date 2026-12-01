/**
 * Tenant switching — server side.
 *
 * The PO holds admin roles in several families (their private tenant plus the
 * three Golden Tenants). These functions list those memberships and persist
 * the chosen one on `profiles.active_family_id`, which
 * `getVerifiedAdminFamily()` reads to resolve every subsequent request.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "@/server/plannerSync.server";
import { canSwitchTenant, type Membership } from "@/lib/tenant/activeFamily";
import { isGhostTenant, tenantDisplayLabel } from "@/lib/tenant/tenantLabels";

export type TenantOption = {
  familyId: string;
  name: string;
  role: string;
  isActive: boolean;
};

async function loadMemberships(userId: string): Promise<Membership[]> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("family_id, role")
    .eq("user_id", userId)
    .eq("is_deleted", false)
    .in("role", ["admin", "caregiver"]);
  return (data ?? []) as Membership[];
}

export async function listTenantOptions(accessToken: string): Promise<{
  canSwitch: boolean;
  activeFamilyId: string;
  tenants: TenantOption[];
}> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const memberships = await loadMemberships(admin.userId);
  const ids = [...new Set(memberships.map((m) => m.family_id))];
  const { data: families } = await supabaseAdmin
    .from("families")
    .select("id, name")
    .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const nameById = new Map((families ?? []).map((f) => [f.id as string, f.name as string]));

  // Content probes for ghost detection. Read-only: an empty leftover tenant is
  // hidden from the switcher, never deleted.
  const counts = await Promise.all(
    ids.map(async (id) => {
      const [{ count: planned }, { count: children }] = await Promise.all([
        supabaseAdmin
          .from("planned_day_items")
          .select("id", { count: "exact", head: true })
          .eq("family_id", id),
        supabaseAdmin
          .from("child_profiles")
          .select("id", { count: "exact", head: true })
          .eq("family_id", id)
          .eq("is_deleted", false),
      ]);
      return { id, planned: planned ?? 0, children: children ?? 0 };
    }),
  );
  const countById = new Map(counts.map((c) => [c.id, c]));

  const tenants = ids
    .map((id) => {
      const rawName = nameById.get(id) ?? id.slice(0, 8);
      const probe = countById.get(id);
      return {
        familyId: id,
        rawName,
        name: tenantDisplayLabel(rawName),
        role: memberships.find((m) => m.family_id === id)?.role ?? "caregiver",
        isActive: id === admin.familyId,
        plannedItemCount: probe?.planned ?? 0,
        childCount: probe?.children ?? 0,
      };
    })
    .filter(
      (tenant) =>
        !isGhostTenant({
          familyId: tenant.familyId,
          name: tenant.rawName,
          isActive: tenant.isActive,
          plannedItemCount: tenant.plannedItemCount,
          childCount: tenant.childCount,
        }),
    )
    .map(({ familyId, name, role, isActive }) => ({ familyId, name, role, isActive }));

  return { canSwitch: canSwitchTenant(memberships), activeFamilyId: admin.familyId, tenants };
}

export async function setActiveTenant(accessToken: string, familyId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const memberships = await loadMemberships(admin.userId);
  if (!memberships.some((m) => m.family_id === familyId)) {
    throw new Error("tenant-not-a-member");
  }
  const { error } = await (supabaseAdmin as any)
    .from("profiles")
    .update({ active_family_id: familyId, updated_by: admin.userId })
    .eq("id", admin.userId);
  if (error) throw new Error("tenant-switch-failed");
  return { ok: true as const, activeFamilyId: familyId };
}
