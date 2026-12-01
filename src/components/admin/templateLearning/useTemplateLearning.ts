import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import {
  getTemplateLearningStateFn,
  learnTemplateFromDayFn,
  setTemplateLearningEnabledFn,
} from "@/server/templateLearning.functions";
import type { TemplateLearningState } from "@/server/templateLearning.server";

const EVENT = "template-learning:changed";
let cache: TemplateLearningState | null = null;
let inflight: Promise<void> | null = null;

async function token() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

function publish(next: TemplateLearningState) {
  cache = next;
  window.dispatchEvent(new Event(EVENT));
}

/** One shared learning state for the Brain Board card, its drawer and the plan notes. */
export function useTemplateLearning(enabled = true) {
  const [state, setState] = useState<TemplateLearningState | null>(cache);

  const reload = useCallback(async () => {
    const accessToken = await token();
    if (!accessToken) return;
    publish(await getTemplateLearningStateFn({ data: { accessToken } }));
  }, []);

  useEffect(() => {
    const onChange = () => setState(cache);
    window.addEventListener(EVENT, onChange);
    if (enabled && !cache && !inflight) {
      inflight = reload()
        .catch((err) => console.warn("[templateLearning] load failed", err))
        .finally(() => {
          inflight = null;
        });
    }
    return () => window.removeEventListener(EVENT, onChange);
  }, [enabled, reload]);

  return {
    state,
    reload,
    setEnabled: async (next: boolean) => {
      const accessToken = await token();
      if (!accessToken) throw new Error("auth");
      publish(await setTemplateLearningEnabledFn({ data: { accessToken, enabled: next } }));
    },
    learnFromDay: async (planDate: string) => {
      const accessToken = await token();
      if (!accessToken) throw new Error("auth");
      const r = await learnTemplateFromDayFn({ data: { accessToken, planDate } });
      publish(r.state);
      return r.created;
    },
  };
}
