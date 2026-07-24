/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";
import { saveBrainRules, BRAIN_RULES_BOUNDS } from "./brainRules.server";

export type BrainRuleProposal = {
  id: string;
  rationale: string | null;
  proposed_patch: Record<string, number>;
  model: string | null;
  created_at: string;
};

export async function listPendingBrainRuleProposals(accessToken: string): Promise<{
  proposals: BrainRuleProposal[];
  isSuperAdmin: boolean;
}> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data } = await (supabaseAdmin as any)
    .from("ai_proposals")
    .select("id, rationale, proposed_patch, model, created_at")
    .eq("family_id", admin.familyId)
    .eq("task", "brain_rule_proposal")
    .eq("target_type", "brain_rules")
    .eq("status", "pending")
    .eq("is_deleted", false)
    .order("created_at", { ascending: false })
    .limit(20);
  return {
    proposals: (data ?? []) as BrainRuleProposal[],
    isSuperAdmin: admin.isSuperAdmin,
  };
}

function sanitizePatch(patch: any): Record<string, number> {
  const out: Record<string, number> = {};
  if (!patch || typeof patch !== "object") return out;
  for (const [k, v] of Object.entries(patch)) {
    const b = (BRAIN_RULES_BOUNDS as any)[k];
    const n = Number(v);
    if (!b || !Number.isFinite(n)) continue;
    out[k] = Math.max(b.min, Math.min(b.max, n));
  }
  return out;
}

export async function applyBrainRuleProposal(input: { accessToken: string; proposalId: string }) {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  if (!admin.isSuperAdmin) throw new Error("super-admin-required");
  const client = supabaseAdmin as any;

  const { data: row, error } = await client
    .from("ai_proposals")
    .select("id, family_id, task, target_type, status, proposed_patch")
    .eq("id", input.proposalId)
    .maybeSingle();
  if (error || !row) throw new Error("proposal-not-found");
  if (row.family_id !== admin.familyId) throw new Error("forbidden");
  if (row.task !== "brain_rule_proposal" || row.target_type !== "brain_rules") {
    throw new Error("wrong-proposal-type");
  }
  if (row.status !== "pending") throw new Error("not-pending");

  const patch = sanitizePatch(row.proposed_patch);
  const accepted = Object.keys(patch);
  if (accepted.length === 0) throw new Error("empty-patch");

  const updated = await saveBrainRules(admin.familyId, patch as any);

  await client
    .from("ai_proposals")
    .update({
      status: "accepted",
      accepted_fields: accepted,
      reviewed_by: admin.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", row.id);

  return { ok: true, rules: updated };
}

export async function dismissBrainRuleProposal(input: { accessToken: string; proposalId: string }) {
  const admin = await getVerifiedAdminFamily(input.accessToken);
  if (!admin.isSuperAdmin) throw new Error("super-admin-required");
  const client = supabaseAdmin as any;
  const { data: row } = await client
    .from("ai_proposals")
    .select("id, family_id, status")
    .eq("id", input.proposalId)
    .maybeSingle();
  if (!row) throw new Error("proposal-not-found");
  if (row.family_id !== admin.familyId) throw new Error("forbidden");
  if (row.status !== "pending") return { ok: true };
  await client
    .from("ai_proposals")
    .update({
      status: "rejected",
      reviewed_by: admin.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", row.id);
  return { ok: true };
}
