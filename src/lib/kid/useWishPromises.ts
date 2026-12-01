/**
 * useWishPromises — live family list of hourglasses / promised days.
 * Optimistic writes + realtime refetch (same pattern as useFocusPhraseLinks).
 * Timed day promises are laid into the plan by the server sync; everything else is presentation.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import i18n from "i18next";
import { supabase } from "@/integrations/supabase/client";
import type { WishPromise } from "@elija-os/core/kid/wishPromise";
import { syncWishPromisePlanFn } from "@/server/wishPromisePlan.functions";
import { readDeviceCopy, storeDeviceCopy } from "@/lib/offline/deviceCopy";

/** Timed day promises are laid into that day's plan by the server; never blocks the save. */
function syncPlan(familyId: string, promiseId?: string, onFail?: () => void) {
  void syncWishPromisePlanFn({ data: { familyId, promiseId } })
    .then((r) => { if (r && (("outcome" in r && r.outcome === "waiting_for_day") || ("inserted" in r && r.inserted === 0))) onFail?.(); })
    .catch(() => onFail?.());
}

// Table arrives with the draft's migration; typed locally until types regenerate.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = (): any => (supabase as unknown as { from: (t: string) => unknown }).from("wish_promises");

type Row = {
  id: string; concept_id: string | null; label: string; kind: "timer" | "day" | "pause"; started_at: string;
  target_at: string | null; target_date: string | null; paused_at: string | null; status: WishPromise["status"]; message_id: string | null;
  target_time?: string | null;
  change_kind?: WishPromise["changeKind"]; changed_at?: string | null;
  replacement_concept_id?: string | null; replacement_label?: string | null; planned_item_id?: string | null; pause_reason?: WishPromise["pauseReason"]; timeless?: boolean | null;
};
const toPromise = (r: Row): WishPromise => ({
  id: r.id, conceptId: r.concept_id, label: r.label, kind: r.kind, startedAt: r.started_at, targetAt: r.target_at,
  targetDate: r.target_date, targetTime: r.target_time ?? null, pausedAt: r.paused_at, status: r.status, messageId: r.message_id,
  changeKind: r.change_kind ?? null, changedAt: r.changed_at ?? null,
  replacementConceptId: r.replacement_concept_id ?? null, replacementLabel: r.replacement_label ?? null, plannedItemId: r.planned_item_id ?? null, pauseReason: r.pause_reason ?? null, timeless: !!r.timeless,
});
/* Kid Pro prepares answers without a chat message ("") — the column is a uuid. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const toRow = (p: Partial<WishPromise>) => {
  const o: Record<string, unknown> = {};
  if (p.conceptId !== undefined) o.concept_id = p.conceptId;
  if (p.label !== undefined) o.label = p.label;
  if (p.kind !== undefined) o.kind = p.kind;
  if (p.startedAt !== undefined) o.started_at = p.startedAt;
  if (p.targetAt !== undefined) o.target_at = p.targetAt;
  if (p.targetDate !== undefined) o.target_date = p.targetDate;
  if (p.targetTime !== undefined) o.target_time = p.targetTime;
  if (p.pausedAt !== undefined) o.paused_at = p.pausedAt;
  if (p.status !== undefined) o.status = p.status;
  if (p.messageId !== undefined) o.message_id = p.messageId && UUID_RE.test(p.messageId) ? p.messageId : null;
  if (p.changeKind !== undefined) o.change_kind = p.changeKind;
  if (p.changedAt !== undefined) o.changed_at = p.changedAt;
  if (p.replacementConceptId !== undefined) o.replacement_concept_id = p.replacementConceptId;
  if (p.replacementLabel !== undefined) o.replacement_label = p.replacementLabel;
  if (p.pauseReason !== undefined) o.pause_reason = p.pauseReason;
  if (p.timeless !== undefined) o.timeless = p.timeless;
  if (p.plannedItemId !== undefined) o.planned_item_id = p.plannedItemId && UUID_RE.test(p.plannedItemId) ? p.plannedItemId : null;
  return o;
};

/* The app names activities by concept_key; the table stores the activity uuid.
   Translate at the boundary so saving never fails on "invalid uuid". */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type KeyMap = { toId: Map<string, string>; toKey: Map<string, string> };
const keyMaps = new Map<string, Promise<KeyMap>>();
function loadKeyMap(familyId: string, fresh = false): Promise<KeyMap> {
  if (!fresh && keyMaps.has(familyId)) return keyMaps.get(familyId)!;
  const p = (async () => {
    // Page through: the Data API stops at 1000 rows without telling us.
    const data: { id: string; concept_key: string | null; family_id: string | null }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data: page, error } = await supabase.from("activity_concepts").select("id, concept_key, family_id").or(`family_id.eq.${familyId},family_id.is.null`).eq("is_deleted", false).order("id").range(from, from + 999);
      if (error) throw error;
      data.push(...((page ?? []) as typeof data));
      if ((page ?? []).length < 1000) break;
    }
    const toId = new Map<string, string>(); const toKey = new Map<string, string>();
    for (const r of (data ?? []) as { id: string; concept_key: string | null; family_id: string | null }[]) {
      if (!r.concept_key) continue;
      if (r.family_id === familyId || !toId.has(r.concept_key)) toId.set(r.concept_key, r.id);
      toKey.set(r.id, r.concept_key);
    }
    return { toId, toKey };
  })();
  keyMaps.set(familyId, p);
  return p;
}
async function toDbId(familyId: string, v: string | null | undefined): Promise<string | null | undefined> {
  if (v == null || UUID.test(v)) return v;
  let m = await loadKeyMap(familyId);
  if (!m.toId.has(v)) m = await loadKeyMap(familyId, true);
  return m.toId.get(v) ?? null;
}
async function rowToDb(familyId: string, o: Record<string, unknown>) {
  if ("concept_id" in o) o.concept_id = await toDbId(familyId, o.concept_id as string | null);
  if ("replacement_concept_id" in o) o.replacement_concept_id = await toDbId(familyId, o.replacement_concept_id as string | null);
  return o;
}

const syncedDays = new Set<string>();
function syncedToday(familyId: string, rows: Row[]) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  const key = `${familyId}:${today}`;
  if (syncedDays.has(key) || !rows.some((r) => r.status === "active" && r.kind === "day" && r.target_date === today && r.target_time)) return;
  syncedDays.add(key);
  // Day not there yet or sync failed → allow a retry on the next reload/realtime tick.
  syncPlan(familyId, undefined, () => { window.setTimeout(() => syncedDays.delete(key), 60_000); });
}

export function useWishPromises(familyId: string | null | undefined) {
  const [list, setListRaw] = useState<WishPromise[]>([]);
  const pending = useRef(0);
  // Flugmodus-Garantie: hourglass, calendar and pause survive an offline reload.
  const setList: typeof setListRaw = useCallback((next) => {
    setListRaw((cur) => {
      const v = typeof next === "function" ? (next as (c: WishPromise[]) => WishPromise[])(cur) : next;
      if (familyId) storeDeviceCopy("wishPromises", familyId, v);
      return v;
    });
  }, [familyId]);
  useEffect(() => {
    if (!familyId) return;
    const copy = readDeviceCopy<WishPromise[]>("wishPromises", familyId);
    if (copy) setListRaw((cur) => (cur.length > 0 ? cur : copy));
  }, [familyId]);

  const reload = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return; // keep the device copy
    if (!familyId) { setListRaw([]); return; }
    const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const { data, error }: { data: unknown; error: unknown } = await table()
      .select("id, concept_id, label, kind, started_at, target_at, target_date, target_time, paused_at, status, message_id, change_kind, changed_at, replacement_concept_id, replacement_label, planned_item_id, pause_reason, timeless")
      .eq("family_id", familyId)
      .or(`status.eq.active,updated_at.gte.${since}`)
      .order("created_at", { ascending: true })
      .limit(100);
    if (error || pending.current > 0) return; // failed read: the device copy stays
    const rows = (data ?? []) as Row[];
    syncedToday(familyId, rows);
    const m = await loadKeyMap(familyId).catch(() => null);
    if (!m) return;
    const k = (v: string | null | undefined) => (v ? m.toKey.get(v) ?? v : v ?? null);
    if (pending.current > 0) return;
    setList(rows.map((r) => toPromise({ ...r, concept_id: k(r.concept_id), replacement_concept_id: k(r.replacement_concept_id) })));
  }, [familyId, setList]);

  useEffect(() => {
    void reload();
    if (!familyId) return;
    const channel = supabase
      .channel(`wish-promises-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "wish_promises", filter: `family_id=eq.${familyId}` }, () => void reload())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [reload, familyId]);

  // Functional updates: two saves in one handler (gentle no + its "when") never read a stale list.
  const run = useCallback(async (apply: (cur: WishPromise[]) => WishPromise[], op: () => PromiseLike<{ error: unknown }>) => {
    let prev: WishPromise[] = [];
    setList((cur) => { prev = cur; return apply(cur); });
    pending.current += 1;
    try {
      const { error } = await op();
      if (error) throw error;
      return true;
    } catch {
      setList(prev);
      toast.error(i18n.t("live:promise.saveFailed"));
      return false;
    } finally {
      pending.current -= 1;
    }
  }, []);

  const create = useCallback((p: Omit<WishPromise, "id" | "status"> & { status?: WishPromise["status"] }) => {
    if (!familyId) return Promise.resolve(false);
    const id = crypto.randomUUID();
    const full: WishPromise = { ...p, id, status: p.status ?? "active" };
    // A message holds at most one open promise: close the older one.
    return run((cur) => [...cur.map((x) => (p.messageId && x.messageId === p.messageId && x.status === "active" ? { ...x, status: "cancelled" as const } : x)), full], async () => {
      if (p.messageId) await table().update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("family_id", familyId).eq("message_id", p.messageId).eq("status", "active");
      const res = await table().insert({ ...(await rowToDb(familyId, toRow(full))), id, family_id: familyId });
      if (!res.error && full.targetTime) syncPlan(familyId, id);
      return res;
    });
  }, [familyId, run]);

  const update = useCallback((id: string, patch: Partial<WishPromise>) => {
    if (!familyId) return Promise.resolve(false);
    const before = list.find((x) => x.id === id);
    return run((cur) => cur.map((x) => (x.id === id ? { ...x, ...patch } : x)), async () => {
      const res = await table().update({ ...(await rowToDb(familyId, toRow(patch))), updated_at: new Date().toISOString() }).eq("family_id", familyId).eq("id", id);
      if (!res.error && (before?.targetTime || patch.targetTime)) syncPlan(familyId, id);
      return res;
    });
  }, [familyId, list, run]);

  return { list, create, update };
}

/* One shared clock tick (every 5 s) so every hourglass moves together. */
let nowMs = Date.now();
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
function subscribe(cb: () => void) {
  subs.add(cb);
  if (!timer) timer = setInterval(() => { nowMs = Date.now(); subs.forEach((s) => s()); }, 5000);
  return () => { subs.delete(cb); if (!subs.size && timer) { clearInterval(timer); timer = null; } };
}
export function usePromiseClock(): number {
  return useSyncExternalStore(subscribe, () => nowMs, () => 0);
}
