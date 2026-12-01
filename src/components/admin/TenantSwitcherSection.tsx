import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { Building2, Check } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { SettingsGroup } from "@/components/admin/settings/SettingsGroup";
import { SettingsRow } from "@/components/admin/settings/SettingsRow";
import { getTenantOptions, switchActiveTenant } from "@/server/tenantSwitch.functions";
import { cn } from "@/lib/utils";

type Tenant = { familyId: string; name: string; role: string; isActive: boolean };

/**
 * Tenant switcher — only rendered for users who hold roles in more than one
 * family (in practice: the PO, who curates the Demo Master and the Onboarding
 * Template alongside their private tenant).
 */
export function TenantSwitcherSection() {
  const { t } = useTranslation(["settings"]);
  const loadTenants = useServerFn(getTenantOptions);
  const switchTenant = useServerFn(switchActiveTenant);

  const [open, setOpen] = useState(false);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [canSwitch, setCanSwitch] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) return;
        const res = await loadTenants({ data: { accessToken } });
        if (!active) return;
        setTenants(res.tenants as Tenant[]);
        setCanSwitch(res.canSwitch);
      } catch {
        /* noop — switcher simply stays hidden */
      }
    })();
    return () => {
      active = false;
    };
  }, [loadTenants]);

  if (!canSwitch) return null;

  const activeName = tenants.find((x) => x.isActive)?.name ?? "";

  async function handlePick(familyId: string) {
    if (pending) return;
    setPending(familyId);
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) return;
      await switchTenant({ data: { accessToken, familyId } });
      window.location.reload();
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <SettingsGroup title={t("settings:tenant.groupTitle")}>
        <SettingsRow
          icon={Building2}
          title={t("settings:tenant.rowTitle")}
          subtitle={t("settings:tenant.rowSubtitle")}
          trailing={<span className="text-sm text-muted-foreground">{activeName}</span>}
          onClick={() => setOpen(true)}
        />
      </SettingsGroup>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{t("settings:tenant.drawerTitle")}</DrawerTitle>
          </DrawerHeader>
          <div className="space-y-1 px-4 pb-8">
            {tenants.map((tenant) => (
              <button
                key={tenant.familyId}
                type="button"
                disabled={pending !== null}
                onClick={() => handlePick(tenant.familyId)}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl border border-border px-4 py-3 text-left transition-colors",
                  "hover:bg-accent/40 disabled:opacity-50",
                  tenant.isActive && "border-primary/60 bg-primary/5",
                )}
              >
                <span>
                  <span className="block text-sm font-medium">{tenant.name}</span>
                  <span className="block text-sm text-muted-foreground">{tenant.role}</span>
                </span>
                {tenant.isActive ? <Check className="h-4 w-4 text-primary" aria-hidden /> : null}
              </button>
            ))}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
