/**
 * Invisible: translates new or changed family texts in the background
 * (after saves, on focus, every few minutes). Never blocks or reports errors.
 */
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useAdminFamilyId } from "@/lib/sync/useAdminFamilyId";
import { useDemoMode } from "@/lib/demo/demoMode";
import { sweepContentTranslationsFn, translateContentFn } from "@/lib/i18n/contentTranslations.functions";
import { TRANSLATE_EVENT } from "@/lib/i18n/requestTranslation";
import { buildTranslationIndex, type TranslationRow } from "@elija-os/core/i18n/localizedContent";
import { selectTranslationTodo, type TriggerItem } from "@elija-os/core/i18n/translationTrigger";

const EVERY_MS = 3 * 60_000;

export function TranslationSweep() {
  const { familyId } = useAdminFamilyId();
  const demo = useDemoMode();
  const qc = useQueryClient();
  useEffect(() => {
    if (!familyId || demo) return;
    let busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await sweepContentTranslationsFn({ data: { familyId, locale: "en" } });
        if (res.written) void qc.invalidateQueries({ queryKey: ["content-translations"] });
        if (res.pending) timer = setTimeout(run, 5_000);
      } catch {
        /* translation pauses quietly; saving is never affected */
      } finally {
        busy = false;
      }
    };
    const kick = () => {
      clearTimeout(timer);
      timer = setTimeout(run, 4_000);
    };
    kick();
    const interval = setInterval(run, EVERY_MS);
    const unsub = qc.getMutationCache().subscribe((e) => {
      if (e.type === "updated" && e.mutation.state.status === "success") kick();
    });
    const onSaved = (e: Event) => {
      const items = ((e as CustomEvent<TriggerItem[]>).detail ?? []).slice(0, 40);
      const cached = qc.getQueryData<TranslationRow[]>(["content-translations", "en"]);
      const todo = selectTranslationTodo(items, cached ? buildTranslationIndex(cached) : null, "en");
      if (todo.length) {
        void translateContentFn({ data: { familyId, locale: "en", items: todo as never } })
          .then((r) => {
            if (r.written) void qc.invalidateQueries({ queryKey: ["content-translations"] });
          })
          .catch(() => undefined);
      }
      kick();
    };
    window.addEventListener(TRANSLATE_EVENT, onSaved);
    window.addEventListener("focus", kick);
    return () => {
      window.removeEventListener(TRANSLATE_EVENT, onSaved);
      clearTimeout(timer);
      clearInterval(interval);
      unsub();
      window.removeEventListener("focus", kick);
    };
  }, [familyId, demo, qc]);
  return null;
}
