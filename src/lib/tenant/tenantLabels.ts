/**
 * Tenant display labels for the PO's tenant switcher.
 *
 * The Golden Tenants carry machine names (`__DEMO_MASTER__`) so no human
 * mistakes them for a real family. The switcher is a human surface, so the
 * underscores are translated away here — presentation only, the stored name
 * is never rewritten.
 */

const GOLDEN_TENANT_LABELS: Record<string, string> = {
  __DEMO_MASTER__: "Demo Master",
  __PUBLIC_DEMO__: "Demo Master",
  __PUBLIC_DEMO_SANDBOX__: "Demo Sandbox",
  __DEMO_SANDBOX__: "Demo Sandbox",
  __ONBOARDING_TEMPLATE__: "Onboarding Template",
};

export function isGoldenTenantName(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(GOLDEN_TENANT_LABELS, name.trim());
}

/**
 * Human label for a tenant. Golden Tenants get a curated name; every other
 * family keeps its human-readable name.
 */
export function tenantDisplayLabel(name: string | null | undefined): string {
  const raw = (name ?? "").trim();
  if (!raw) return "Unnamed family";
  const golden = GOLDEN_TENANT_LABELS[raw];
  if (golden) return golden;
  // Defensive: any other __MACHINE_NAME__ becomes Title Case rather than shouting.
  if (/^__[A-Z0-9_]+__$/.test(raw)) {
    return raw
      .replace(/^__|__$/g, "")
      .toLowerCase()
      .split("_")
      .filter(Boolean)
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join(" ");
  }
  return raw;
}

export type TenantGhostInput = {
  familyId: string;
  name: string;
  isActive: boolean;
  plannedItemCount: number;
  childCount: number;
};

/**
 * Hides "ghost" tenants: an inactive, non-golden family with no planned items
 * and no children is a leftover shell from an earlier signup. Nothing is
 * deleted — it simply stops cluttering the switcher.
 */
export function isGhostTenant(tenant: TenantGhostInput): boolean {
  if (tenant.isActive) return false;
  if (isGoldenTenantName(tenant.name)) return false;
  return tenant.plannedItemCount === 0 && tenant.childCount === 0;
}
