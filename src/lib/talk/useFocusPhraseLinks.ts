/**
 * useFocusPhraseLinks — live source for the Focus Mode sentences of ONE
 * activity (family rows of `focus_phrase_links`). Optimistic writes +
 * realtime refetch, like `useTalkBoardPrefs`; never a one-shot fetch.
 * Presentation only: nothing here touches the plan.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  FOCUS_ANCHOR_DONE,
  FOCUS_ANCHOR_HELP,
  FOCUS_CANON_DEFAULTS,
  FOCUS_CANON_DEFAULTS_ENABLED,
  type FocusLinkRow,
} from "@elija-os/core/kid/focusMode";

// The table arrives with the draft's migration; typed locally until types regenerate.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = (): any => (supabase as unknown as { from: (t: string) => unknown }).from("focus_phrase_links");

export function useFocusPhraseLinks(familyId: string | null | undefined, conceptKey: string | null | undefined, failedMessage: string) {
  const [rows, setRows] = useState<FocusLinkRow[]>([]);
  const pending = useRef(0);
  const rowsRef = useRef<FocusLinkRow[]>([]);
  rowsRef.current = rows;

  const reload = useCallback(async () => {
    if (!familyId || !conceptKey) { setRows([]); return; }
    const { data, error }: { data: unknown; error: unknown } = await table()
      .select("phrase_key, sort_order, hidden")
      .eq("family_id", familyId)
      .eq("concept_key", conceptKey);
    if (error || pending.current > 0) return;
    setRows(((data ?? []) as Array<{ phrase_key: string; sort_order: number; hidden: boolean }>).map((r) => ({
      phraseKey: r.phrase_key, sortOrder: r.sort_order, hidden: r.hidden,
    })));
  }, [familyId, conceptKey]);

  useEffect(() => {
    void reload();
    if (!familyId) return;
    const channel = supabase
      .channel(`focus-links-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "focus_phrase_links", filter: `family_id=eq.${familyId}` }, () => void reload())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [reload, familyId]);

  const write = useCallback(async (next: FocusLinkRow[], op: () => PromiseLike<{ error: unknown }>) => {
    const prev = rowsRef.current;
    rowsRef.current = next;
    setRows(next);
    pending.current += 1;
    try {
      const { error } = await op();
      if (error) throw error;
    } catch {
      rowsRef.current = prev;
      setRows(prev);
      toast.error(failedMessage);
    } finally {
      pending.current -= 1;
    }
  }, [failedMessage]);

  const upsert = (list: FocusLinkRow[]) =>
    table().upsert(
      list.map((r) => ({ family_id: familyId, concept_key: conceptKey, phrase_key: r.phraseKey, sort_order: r.sortOrder, hidden: r.hidden, updated_at: new Date().toISOString() })) as never,
      { onConflict: "family_id,concept_key,phrase_key" },
    );

  const add = useCallback((phraseKey: string) => {
    if (!familyId || !conceptKey || phraseKey === FOCUS_ANCHOR_DONE || phraseKey === FOCUS_ANCHOR_HELP) return;
    const cur = rowsRef.current;
    const order = cur.reduce((m, r) => Math.max(m, r.sortOrder), -1) + 1;
    const row = { phraseKey, sortOrder: order, hidden: false };
    void write([...cur.filter((r) => r.phraseKey !== phraseKey), row], () => upsert([row]));
  }, [rows, familyId, conceptKey, write]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = useCallback((phraseKey: string) => {
    if (!familyId || !conceptKey) return;
    const isCanon = FOCUS_CANON_DEFAULTS_ENABLED && (FOCUS_CANON_DEFAULTS[conceptKey] ?? []).includes(phraseKey);
    if (isCanon) {
      const row = { phraseKey, sortOrder: rowsRef.current.find((r) => r.phraseKey === phraseKey)?.sortOrder ?? 0, hidden: true };
      void write([...rowsRef.current.filter((r) => r.phraseKey !== phraseKey), row], () => upsert([row]));
      return;
    }
    void write(rowsRef.current.filter((r) => r.phraseKey !== phraseKey), () =>
      table().delete().eq("family_id", familyId).eq("concept_key", conceptKey).eq("phrase_key", phraseKey),
    );
  }, [rows, familyId, conceptKey, write]); // eslint-disable-line react-hooks/exhaustive-deps

  const reorder = useCallback((ordered: FocusLinkRow[]) => {
    if (!familyId || !conceptKey) return;
    const hidden = rowsRef.current.filter((r) => r.hidden && !ordered.some((o) => o.phraseKey === r.phraseKey));
    void write([...ordered, ...hidden], () => upsert(ordered));
  }, [rows, familyId, conceptKey, write]); // eslint-disable-line react-hooks/exhaustive-deps

  return { rows, add, remove, reorder };
}
