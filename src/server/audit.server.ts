import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type AuditSummary = {
  updatedAt: string | null;
  updatedBy: string | null;
  updatedByName: string | null;
};

export async function getAuditSummary(updatedBy?: string | null, updatedAt?: string | null) {
  if (!updatedBy) {
    return { updatedAt: updatedAt ?? null, updatedBy: null, updatedByName: null } satisfies AuditSummary;
  }

  const { data } = await supabaseAdmin
    .from("profiles")
    .select("display_name")
    .eq("id", updatedBy)
    .maybeSingle();

  return {
    updatedAt: updatedAt ?? null,
    updatedBy,
    updatedByName: data?.display_name ?? null,
  } satisfies AuditSummary;
}

export function formatAuditActorName(summary?: AuditSummary | null) {
  return summary?.updatedByName || "Unknown parent";
}
