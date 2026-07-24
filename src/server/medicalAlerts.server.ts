/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

export type MedicalAlertProposal = {
  id: string;
  rationale: string | null;
  metricKey: string | null;
  created_at: string;
};

export async function listPendingMedicalAlerts(accessToken: string): Promise<{
  alerts: MedicalAlertProposal[];
  isSuperAdmin: boolean;
}> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data } = await (supabaseAdmin as any)
    .from("ai_proposals")
    .select("id, rationale, input_payload, created_at")
    .eq("family_id", admin.familyId)
    .eq("task", "medical_trend_alert")
    .eq("status", "pending")
    .eq("is_deleted", false)
    .order("created_at", { ascending: false })
    .limit(20);
  const alerts: MedicalAlertProposal[] = ((data ?? []) as any[]).map((r) => ({
    id: r.id as string,
    rationale: (r.rationale as string | null) ?? null,
    metricKey:
      typeof r.input_payload?.metricKey === "string"
        ? (r.input_payload.metricKey as string)
        : null,
    created_at: r.created_at as string,
  }));
  return { alerts, isSuperAdmin: admin.isSuperAdmin };
}

export async function acknowledgeMedicalAlert(input: {
  accessToken: string;
  proposalId: string;
}): Promise<{ ok: true }> {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  const client = supabaseAdmin as any;
  const { data: row } = await client
    .from("ai_proposals")
    .select("id, family_id, task, status")
    .eq("id", input.proposalId)
    .maybeSingle();
  if (!row) throw new Error("alert-not-found");
  if (row.family_id !== admin.familyId) throw new Error("forbidden");
  if (row.task !== "medical_trend_alert") throw new Error("wrong-type");
  if (row.status !== "pending") return { ok: true };
  await client
    .from("ai_proposals")
    .update({
      status: "accepted",
      reviewed_by: admin.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", row.id);
  return { ok: true };
}
