import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { EMPTY_FOCUS_STATE, type FocusState } from "@elija-os/core/kid/focusSync";

function mapState(row: Record<string, unknown> | null): FocusState {
  if (!row) return EMPTY_FOCUS_STATE;
  return {
    commandSequence: Number(row.command_sequence ?? 0), commandOpen: row.command_open === true,
    commandAt: typeof row.command_at === "string" ? row.command_at : null,
    observedOpen: row.observed_open === true, observedSequence: Number(row.observed_sequence ?? 0),
    observedAt: typeof row.observed_at === "string" ? row.observed_at : null,
  };
}
const auth = z.object({ accessToken: z.string().min(1) });
export const getKidFocusFn = createServerFn({ method: "POST" }).inputValidator((v) => auth.parse(v)).handler(async ({ data }) => {
  const { getVerifiedAdminFamily } = await import("@/server/plannerSync.server");
  const admin = await getVerifiedAdminFamily(data.accessToken);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row, error } = await supabaseAdmin.from("kid_focus_state").select("*").eq("family_id", admin.familyId).maybeSingle();
  if (error) throw error;
  return mapState(row);
});
export const commandKidFocusFn = createServerFn({ method: "POST" }).inputValidator((v) => auth.extend({ open: z.boolean() }).parse(v)).handler(async ({ data }) => {
  const { getVerifiedAdminFamily } = await import("@/server/plannerSync.server");
  const admin = await getVerifiedAdminFamily(data.accessToken);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: rows, error } = await supabaseAdmin.rpc("command_kid_focus", { p_family_id: admin.familyId, p_open: data.open });
  if (error) throw error;
  return mapState(rows?.[0] ?? null);
});
export const observeKidFocusFn = createServerFn({ method: "POST" }).inputValidator((v) => auth.extend({ open: z.boolean(), sequence: z.number().int().nonnegative() }).parse(v)).handler(async ({ data }) => {
  const { getVerifiedAdminFamily } = await import("@/server/plannerSync.server");
  const admin = await getVerifiedAdminFamily(data.accessToken);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: rows, error } = await supabaseAdmin.rpc("observe_kid_focus", { p_family_id: admin.familyId, p_open: data.open, p_sequence: data.sequence });
  if (error) throw error;
  return rows?.[0] ? mapState(rows[0]) : null;
});