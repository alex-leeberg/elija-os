/**
 * Phase 8.4 — Future Timeline (pending to-dos & appointments).
 *
 * Items appear ABOVE "Today" on the Life Timeline so nothing is hidden in tabs.
 * Used by both the admin UI and the Bear agent (create / update / complete).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

export type FutureItemKind = "todo" | "appointment" | "reminder" | "milestone";
export type FutureItemPriority = "low" | "normal" | "high" | "urgent";
export type FutureItemStatus = "pending" | "in_progress" | "completed" | "cancelled";

export type FutureItem = {
  id: string;
  title: string;
  notes: string | null;
  kind: FutureItemKind;
  priority: FutureItemPriority;
  dueDate: string | null;
  dueTime: string | null;
  status: FutureItemStatus;
  completedAt: string | null;
  tags: string[];
  metadata: { [key: string]: string | number | boolean | null };
  sourceDocumentId: string | null;
  createdAt: string;
  updatedAt: string;
};

const KINDS: FutureItemKind[] = ["todo", "appointment", "reminder", "milestone"];
const PRIORITIES: FutureItemPriority[] = ["low", "normal", "high", "urgent"];
const STATUSES: FutureItemStatus[] = ["pending", "in_progress", "completed", "cancelled"];

function rowToItem(row: any): FutureItem {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes ?? null,
    kind: row.kind,
    priority: row.priority,
    dueDate: row.due_date ?? null,
    dueTime: row.due_time ?? null,
    status: row.status,
    completedAt: row.completed_at ?? null,
    tags: row.tags ?? [],
    metadata: row.metadata ?? {},
    sourceDocumentId: row.source_document_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/* ---------------- Public reads ---------------- */

export async function listFutureItems(input: {
  accessToken: string;
  includeCompleted?: boolean;
  limit?: number;
  dueDate?: string;
}): Promise<{ items: FutureItem[] }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const limit = Math.min(200, Math.max(1, input.limit ?? 100));

  let q = supabaseAdmin
    .from("future_timeline_items")
    .select(
      "id, title, notes, kind, priority, due_date, due_time, status, completed_at, tags, metadata, source_document_id, created_at, updated_at",
    )
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);

  if (!input.includeCompleted) {
    q = q.in("status", ["pending", "in_progress"]);
  }
  if (input.dueDate) q = q.eq("due_date", input.dueDate);

  const { data, error } = await q
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("priority", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error("future-items-load-failed");

  return { items: (data ?? []).map(rowToItem) };
}

/* ---------------- Mutations (used by UI + agent) ---------------- */

export type ReminderChannel = "sms" | "web" | "both";
export type ReminderSource = "web" | "sms" | "agent" | "daily_log" | "health_ingest";

export type CreateFutureItemInput = {
  familyId: string;
  userId: string | null;
  title: string;
  notes?: string | null;
  kind?: FutureItemKind;
  priority?: FutureItemPriority;
  dueDate?: string | null;
  dueTime?: string | null;
  tags?: string[];
  /** Reminder-specific fields (used when kind='reminder') */
  recipientUserIds?: string[];
  channel?: ReminderChannel;
  repeatUntilDone?: boolean;
  source?: ReminderSource;
};

export async function createFutureItemRaw(input: CreateFutureItemInput): Promise<FutureItem> {
  const title = input.title.trim();
  if (!title) throw new Error("future-item-title-required");
  const kind = KINDS.includes(input.kind as FutureItemKind) ? input.kind : "todo";
  const priority = PRIORITIES.includes(input.priority as FutureItemPriority)
    ? input.priority
    : "normal";

  const insertRow: Record<string, unknown> = {
    family_id: input.familyId,
    title: title.slice(0, 280),
    notes: input.notes?.trim() || null,
    kind,
    priority,
    due_date: input.dueDate || null,
    due_time: input.dueTime || null,
    tags: input.tags ?? [],
    created_by: input.userId,
    updated_by: input.userId,
  };
  if (input.recipientUserIds !== undefined) insertRow.recipient_user_ids = input.recipientUserIds;
  if (input.channel) insertRow.channel = input.channel;
  if (input.repeatUntilDone !== undefined) insertRow.repeat_until_done = input.repeatUntilDone;
  if (input.source) insertRow.source = input.source;

  const { data, error } = await supabaseAdmin
    .from("future_timeline_items")
    .insert(insertRow as never)
    .select(
      "id, title, notes, kind, priority, due_date, due_time, status, completed_at, tags, metadata, created_at, updated_at",
    )
    .single();

  if (error || !data) throw new Error("future-item-create-failed");
  return rowToItem(data);
}

/* ---------- Reminder helpers (used by bear agent + cron) ---------- */

/**
 * Snooze a reminder by either a relative number of minutes from now or by an
 * absolute ISO datetime. Resets reminder send-state so the cron will re-fire.
 */
export async function snoozeReminderRaw(input: {
  familyId: string;
  userId: string | null;
  reminderId: string;
  whenIso?: string | null;
  relativeMinutes?: number | null;
}): Promise<{ id: string; dueDate: string | null; dueTime: string | null }> {
  let target: Date | null = null;
  if (input.whenIso) {
    const parsed = new Date(input.whenIso);
    if (!Number.isNaN(parsed.getTime())) target = parsed;
  }
  if (!target && typeof input.relativeMinutes === "number" && input.relativeMinutes > 0) {
    target = new Date(Date.now() + input.relativeMinutes * 60_000);
  }
  if (!target) throw new Error("snooze-needs-time");

  const due_date = target.toISOString().slice(0, 10);
  const due_time = target.toISOString().slice(11, 16);

  // Atomically increment snooze_count and clear send-state markers.
  const { data: cur } = await supabaseAdmin
    .from("future_timeline_items")
    .select("snooze_count")
    .eq("id", input.reminderId)
    .eq("family_id", input.familyId)
    .maybeSingle();
  const snooze = (((cur as { snooze_count?: number } | null)?.snooze_count) ?? 0) + 1;

  const { error } = await supabaseAdmin
    .from("future_timeline_items")
    .update({
      due_date,
      due_time,
      status: "pending",
      reminder_sms_sent_at: null,
      reminder_web_sent_at: null,
      last_fired_at: null,
      snooze_count: snooze,
      updated_by: input.userId,
    } as never)
    .eq("id", input.reminderId)
    .eq("family_id", input.familyId);
  if (error) throw new Error("snooze-failed");
  return { id: input.reminderId, dueDate: due_date, dueTime: due_time };
}

export async function cancelReminderRaw(input: {
  familyId: string;
  userId: string | null;
  reminderId: string;
}): Promise<{ id: string }> {
  const { error } = await supabaseAdmin
    .from("future_timeline_items")
    .update({ status: "cancelled", updated_by: input.userId } as never)
    .eq("id", input.reminderId)
    .eq("family_id", input.familyId);
  if (error) throw new Error("cancel-failed");
  return { id: input.reminderId };
}

export async function listActiveRemindersRaw(input: {
  familyId: string;
  limit?: number;
}): Promise<FutureItem[]> {
  const { data } = await supabaseAdmin
    .from("future_timeline_items")
    .select(
      "id, title, notes, kind, priority, due_date, due_time, status, completed_at, tags, metadata, created_at, updated_at",
    )
    .eq("family_id", input.familyId)
    .eq("is_deleted", false)
    .eq("kind", "reminder")
    .in("status", ["pending", "in_progress"])
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("due_time", { ascending: true, nullsFirst: true })
    .limit(Math.min(50, input.limit ?? 20));
  return (data ?? []).map(rowToItem);
}

export async function listActiveReminders(input: {
  accessToken: string;
  limit?: number;
}): Promise<{ items: FutureItem[] }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const items = await listActiveRemindersRaw({ familyId: admin.familyId, limit: input.limit });
  return { items };
}

export async function snoozeReminder(input: {
  accessToken: string;
  reminderId: string;
  whenIso?: string | null;
  relativeMinutes?: number | null;
}): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  await snoozeReminderRaw({
    familyId: admin.familyId,
    userId: admin.userId ?? null,
    reminderId: input.reminderId,
    whenIso: input.whenIso ?? null,
    relativeMinutes: input.relativeMinutes ?? null,
  });
  return { ok: true };
}

export async function cancelReminder(input: {
  accessToken: string;
  reminderId: string;
}): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  await cancelReminderRaw({
    familyId: admin.familyId,
    userId: admin.userId ?? null,
    reminderId: input.reminderId,
  });
  return { ok: true };
}

export async function createFutureItem(input: {
  accessToken: string;
  title: string;
  notes?: string | null;
  kind?: FutureItemKind;
  priority?: FutureItemPriority;
  dueDate?: string | null;
  dueTime?: string | null;
  tags?: string[];
}): Promise<FutureItem> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  return createFutureItemRaw({
    familyId: admin.familyId,
    userId: admin.userId ?? null,
    title: input.title,
    notes: input.notes,
    kind: input.kind,
    priority: input.priority,
    dueDate: input.dueDate,
    dueTime: input.dueTime,
    tags: input.tags,
  });
}

export type UpdateFutureItemInput = {
  familyId: string;
  userId: string | null;
  itemId: string;
  patch: Partial<{
    title: string;
    notes: string | null;
    kind: FutureItemKind;
    priority: FutureItemPriority;
    dueDate: string | null;
    dueTime: string | null;
    status: FutureItemStatus;
    tags: string[];
  }>;
};

export async function updateFutureItemRaw(input: UpdateFutureItemInput): Promise<FutureItem> {
  const patch: Record<string, unknown> = { updated_by: input.userId };
  if (input.patch.title !== undefined) patch.title = input.patch.title.slice(0, 280);
  if (input.patch.notes !== undefined) patch.notes = input.patch.notes ?? null;
  if (input.patch.kind && KINDS.includes(input.patch.kind)) patch.kind = input.patch.kind;
  if (input.patch.priority && PRIORITIES.includes(input.patch.priority))
    patch.priority = input.patch.priority;
  if (input.patch.dueDate !== undefined) patch.due_date = input.patch.dueDate;
  if (input.patch.dueTime !== undefined) patch.due_time = input.patch.dueTime;
  if (input.patch.status && STATUSES.includes(input.patch.status)) {
    patch.status = input.patch.status;
    if (input.patch.status === "completed") {
      patch.completed_at = new Date().toISOString();
      patch.completed_by = input.userId;
    } else {
      patch.completed_at = null;
      patch.completed_by = null;
    }
  }
  if (input.patch.tags) patch.tags = input.patch.tags;

  const { data, error } = await supabaseAdmin
    .from("future_timeline_items")
    .update(patch as never)
    .eq("id", input.itemId)
    .eq("family_id", input.familyId)
    .eq("is_deleted", false)
    .select(
      "id, title, notes, kind, priority, due_date, due_time, status, completed_at, tags, metadata, created_at, updated_at",
    )
    .single();

  if (error || !data) throw new Error("future-item-update-failed");
  return rowToItem(data);
}

export async function updateFutureItem(input: {
  accessToken: string;
  itemId: string;
  patch: UpdateFutureItemInput["patch"];
}): Promise<FutureItem> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  return updateFutureItemRaw({
    familyId: admin.familyId,
    userId: admin.userId ?? null,
    itemId: input.itemId,
    patch: input.patch,
  });
}

export async function completeFutureItem(input: {
  accessToken: string;
  itemId: string;
}): Promise<FutureItem> {
  return updateFutureItem({
    accessToken: input.accessToken,
    itemId: input.itemId,
    patch: { status: "completed" },
  });
}

export async function archiveFutureItem(input: {
  accessToken: string;
  itemId: string;
  archive: boolean;
}): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const { error } = await supabaseAdmin
    .from("future_timeline_items")
    .update({ is_deleted: input.archive, updated_by: admin.userId ?? null })
    .eq("id", input.itemId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("future-item-archive-failed");
  return { ok: true };
}
