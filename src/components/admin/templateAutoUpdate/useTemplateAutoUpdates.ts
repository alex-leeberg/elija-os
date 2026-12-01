import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import {
  acceptTemplateAutoUpdateProposalFn,
  acknowledgeTemplateAutoUpdatesFn,
  dismissTemplateAutoUpdateProposalFn,
  setTemplateAutoUpdateApprovalFn,
  getTemplateAutoUpdatesFn,
  restoreTemplateSnapshotFn,
  revertTemplateAutoUpdateFn,
  setTemplateAutoUpdateModeFn,
} from "@/server/templateAutoUpdate.functions";
import type { TemplateAutoUpdateState } from "@/server/templateAutoUpdate.server";
import type { AutoUpdateApproval, AutoUpdateMode } from "@elija-os/core/planner/templateAutoUpdate";

const EVENT = "template-auto-updates:changed";
let cache: TemplateAutoUpdateState | null = null;
let inflight: Promise<void> | null = null;

async function token() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

function publish(next: TemplateAutoUpdateState) {
  cache = next;
  window.dispatchEvent(new Event(EVENT));
}

/** One shared state for Live, Plan and Brain Board; the server check runs once per day. */
export function useTemplateAutoUpdates(enabled = true) {
  const [state, setState] = useState<TemplateAutoUpdateState | null>(cache);

  useEffect(() => {
    const onChange = () => setState(cache);
    window.addEventListener(EVENT, onChange);
    if (enabled && !cache && !inflight) {
      inflight = (async () => {
        try {
          const accessToken = await token();
          if (!accessToken) return;
          publish(await getTemplateAutoUpdatesFn({ data: { accessToken } }));
        } catch (err) {
          console.warn("[templateAutoUpdate] load failed", err);
        } finally {
          inflight = null;
        }
      })();
    }
    return () => window.removeEventListener(EVENT, onChange);
  }, [enabled]);

  const run = useCallback(async (fn: (accessToken: string) => Promise<TemplateAutoUpdateState>) => {
    const accessToken = await token();
    if (!accessToken) throw new Error("auth");
    publish(await fn(accessToken));
  }, []);

  return {
    state,
    acknowledge: (ids?: string[]) => run((accessToken) => acknowledgeTemplateAutoUpdatesFn({ data: { accessToken, ids } })),
    revert: (id: string) => run((accessToken) => revertTemplateAutoUpdateFn({ data: { accessToken, id } })),
    restore: (id: string) => run((accessToken) => restoreTemplateSnapshotFn({ data: { accessToken, id } })),
    accept: (id: string) => run((accessToken) => acceptTemplateAutoUpdateProposalFn({ data: { accessToken, id } })),
    dismiss: (id: string) => run((accessToken) => dismissTemplateAutoUpdateProposalFn({ data: { accessToken, id } })),
    setApproval: (approval: AutoUpdateApproval) => run((accessToken) => setTemplateAutoUpdateApprovalFn({ data: { accessToken, approval } })),
    setMode: (mode: AutoUpdateMode) => run((accessToken) => setTemplateAutoUpdateModeFn({ data: { accessToken, mode } })),
  };
}

export const OPEN_TEMPLATE_AUTO_UPDATE_DRAWER = "template-auto-updates:open";
export function openTemplateAutoUpdateDrawer() {
  window.dispatchEvent(new Event(OPEN_TEMPLATE_AUTO_UPDATE_DRAWER));
}
