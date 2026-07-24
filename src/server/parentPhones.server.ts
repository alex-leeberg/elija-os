/**
 * Phase 6.4 — Parent phone registry (server-only).
 *
 * Maps E.164 phone numbers to (family_id, user_id) so the inbound SMS
 * webhook can route a Twilio "From" number to the right family + parent.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

export type ParentPhoneRow = {
  id: string;
  phoneE164: string;
  displayName: string | null;
  twilioNumber: string | null;
  userId: string;
  createdAt: string;
};

const E164_RE = /^\+[1-9]\d{6,14}$/;

export function normalizePhoneE164(input: string): string {
  const trimmed = input.trim().replace(/[\s()\-.]/g, "");
  if (!E164_RE.test(trimmed)) throw new Error("invalid-e164");
  return trimmed;
}

export async function listParentPhones(accessToken: string): Promise<ParentPhoneRow[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data } = await (supabaseAdmin as any)
    .from("parent_phone_links")
    .select("id, phone_e164, display_name, twilio_number, user_id, created_at")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("created_at", { ascending: true });

  return (data ?? []).map((r: any) => ({
    id: r.id,
    phoneE164: r.phone_e164,
    displayName: r.display_name,
    twilioNumber: r.twilio_number,
    userId: r.user_id,
    createdAt: r.created_at,
  }));
}

export async function addParentPhone(
  accessToken: string,
  input: { phoneE164: string; displayName?: string | null; twilioNumber?: string | null },
): Promise<ParentPhoneRow[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const phone = normalizePhoneE164(input.phoneE164);

  const client = supabaseAdmin as any;
  // Check if a soft-deleted row exists — undelete it instead of duplicating.
  const { data: existing } = await client
    .from("parent_phone_links")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("phone_e164", phone)
    .maybeSingle();

  if (existing?.id) {
    await client
      .from("parent_phone_links")
      .update({
        is_deleted: false,
        user_id: admin.userId,
        display_name: input.displayName ?? admin.displayName,
        twilio_number: input.twilioNumber ?? null,
        updated_by: admin.userId,
      })
      .eq("id", existing.id)
      .eq("family_id", admin.familyId);
  } else {
    const { error } = await client.from("parent_phone_links").insert({
      family_id: admin.familyId,
      user_id: admin.userId,
      phone_e164: phone,
      display_name: input.displayName ?? admin.displayName,
      twilio_number: input.twilioNumber ?? null,
      created_by: admin.userId,
      updated_by: admin.userId,
    });
    if (error) throw new Error("parent-phone-insert-failed");
  }

  return listParentPhones(accessToken);
}

export async function removeParentPhone(
  accessToken: string,
  linkId: string,
): Promise<ParentPhoneRow[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("parent_phone_links")
    .update({ is_deleted: true, updated_by: admin.userId })
    .eq("id", linkId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("parent-phone-remove-failed");
  return listParentPhones(accessToken);
}
