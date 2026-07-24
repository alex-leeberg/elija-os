/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

export type LocationZone = "ground_floor" | "upstairs" | "basement" | "outside" | "vehicle" | "external" | "other";

export type LocationRow = {
  id: string;
  label: string;
  zone: LocationZone;
  shortCode: number;
  sortOrder: number;
  updatedAt: string;
};

export type LocationInput = {
  label: string;
  zone: LocationZone;
  sortOrder?: number;
};

const VALID_ZONES: ReadonlySet<LocationZone> = new Set([
  "ground_floor",
  "upstairs",
  "basement",
  "outside",
  "vehicle",
  "external",
  "other",
]);

function cleanLabel(value: string) {
  return (value ?? "").trim().slice(0, 80);
}

function normalizeZone(value: string): LocationZone {
  return VALID_ZONES.has(value as LocationZone) ? (value as LocationZone) : "other";
}

export async function listFamilyLocations(familyId: string): Promise<LocationRow[]> {
  const db = supabaseAdmin as any;
  const { data, error } = await db
    .from("locations")
    .select("id, label, zone, short_code, sort_order, updated_at")
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("sort_order", { ascending: true })
    .order("label", { ascending: true });
  if (error) throw new Error("locations-load-failed");
  return (data ?? []).map((row: any) => ({
    id: row.id,
    label: row.label,
    zone: normalizeZone(row.zone),
    shortCode: Number(row.short_code) || 0,
    sortOrder: Number(row.sort_order) || 0,
    updatedAt: row.updated_at,
  }));
}

async function nextShortCode(familyId: string): Promise<number> {
  const db = supabaseAdmin as any;
  const { data, error } = await db
    .from("locations")
    .select("short_code")
    .eq("family_id", familyId)
    .order("short_code", { ascending: false })
    .limit(1);
  if (error) throw new Error("locations-shortcode-failed");
  const max = Array.isArray(data) && data.length ? Number(data[0].short_code) || 0 : 0;
  return max + 1;
}

export async function createLocation(accessToken: string, input: LocationInput) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const label = cleanLabel(input.label);
  if (!label) throw new Error("location-label-required");
  const zone = normalizeZone(input.zone);
  const shortCode = await nextShortCode(admin.familyId);
  const db = supabaseAdmin as any;
  const { data, error } = await db
    .from("locations")
    .insert({
      family_id: admin.familyId,
      label,
      zone,
      short_code: shortCode,
      sort_order: input.sortOrder ?? shortCode,
      created_by: admin.userId,
      updated_by: admin.userId,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error("location-create-failed");
  return { ok: true, id: data.id as string, shortCode };
}

export async function updateLocation(
  accessToken: string,
  locationId: string,
  input: LocationInput,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const label = cleanLabel(input.label);
  if (!label) throw new Error("location-label-required");
  const db = supabaseAdmin as any;
  const { error } = await db
    .from("locations")
    .update({
      label,
      zone: normalizeZone(input.zone),
      sort_order: input.sortOrder ?? 0,
      updated_by: admin.userId,
    })
    .eq("id", locationId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  if (error) throw new Error("location-update-failed");
  return { ok: true };
}

export async function softDeleteLocation(accessToken: string, locationId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const db = supabaseAdmin as any;
  // Refuse delete if any non-deleted concept references it.
  const { data: refs, error: refError } = await db
    .from("activity_concepts")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("location_id", locationId)
    .eq("is_deleted", false)
    .limit(1);
  if (refError) throw new Error("location-refcheck-failed");
  if (Array.isArray(refs) && refs.length > 0) throw new Error("location-in-use");
  const { error } = await db
    .from("locations")
    .update({ is_deleted: true, updated_by: admin.userId })
    .eq("id", locationId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("location-delete-failed");
  return { ok: true };
}
