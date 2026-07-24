/**
 * Server helpers for `life_events` — significant family events overlaid on the
 * Somatogram (e.g. "Got feeding tube", "Started school"). Pure data plane;
 * triggers no agent side-effects.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

export type LifeEventDto = {
  id: string;
  title: string;
  occurredOn: string; // YYYY-MM-DD
};

export async function listLifeEvents(accessToken: string): Promise<LifeEventDto[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data, error } = await supabaseAdmin
    .from("life_events")
    .select("id, title, occurred_on")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("occurred_on", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id as string,
    title: row.title as string,
    occurredOn: row.occurred_on as string,
  }));
}

export async function createLifeEvent(
  accessToken: string,
  input: { title: string; occurredOn: string },
): Promise<LifeEventDto> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data, error } = await supabaseAdmin
    .from("life_events")
    .insert({
      family_id: admin.familyId,
      title: input.title.trim(),
      occurred_on: input.occurredOn,
      created_by: admin.userId,
    })
    .select("id, title, occurred_on")
    .single();
  if (error) throw new Error(error.message);
  return {
    id: data.id as string,
    title: data.title as string,
    occurredOn: data.occurred_on as string,
  };
}

export async function deleteLifeEvent(
  accessToken: string,
  eventId: string,
): Promise<void> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { error } = await supabaseAdmin
    .from("life_events")
    .update({ is_deleted: true })
    .eq("id", eventId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(error.message);
}
