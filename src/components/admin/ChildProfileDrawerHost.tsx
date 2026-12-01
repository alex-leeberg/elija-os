/**
 * Child-profile drawer host.
 *
 * The "missing biological sex" nudge (and anything else that needs the child
 * profile) must be able to open the profile editor *in place* — the No Dead
 * Ends rule: never route the caregiver away from Live just to fill in a field.
 *
 * Mounted once in the admin shell; the drawer stacks above the sticky Live
 * header (`z-50`) via the explicit `z-[70]` escape hatch.
 */
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { AdminConfigDrawer } from "@/components/admin/AdminConfigDrawer";
import { ChildProfilePanel } from "@/components/admin/ChildProfilePanel";
import { supabase } from "@/integrations/supabase/client";

type Ctx = {
  openChildProfile: () => void;
  /** Bumps every time the drawer closes, so watchers can re-read the profile. */
  closedAt: number;
};

const ChildProfileDrawerContext = createContext<Ctx>({
  openChildProfile: () => {},
  closedAt: 0,
});

export function useChildProfileDrawer(): Ctx {
  return useContext(ChildProfileDrawerContext);
}

async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("admin-auth-required");
  return token;
}

export function ChildProfileDrawerHost({ children }: { children: ReactNode }) {
  const { t } = useTranslation(["settings"]);
  const [open, setOpen] = useState(false);
  const [closedAt, setClosedAt] = useState(0);

  const openChildProfile = useCallback(() => setOpen(true), []);
  const value = useMemo(() => ({ openChildProfile, closedAt }), [openChildProfile, closedAt]);

  return (
    <ChildProfileDrawerContext.Provider value={value}>
      {children}
      <AdminConfigDrawer
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setClosedAt(Date.now());
        }}
        title={t("settings:drawers.childTitle")}
        contentClassName="z-[70]"
        overlayClassName="z-[70]"
      >
        <ChildProfilePanel getAccessToken={getAccessToken} />
      </AdminConfigDrawer>
    </ChildProfileDrawerContext.Provider>
  );
}
