/**
 * Epic 9.12 Phase 4 — Proactive Preparation cron.
 * Generates AI drafts for upcoming future_timeline_items whose due_date is
 * within `proactive_prep_lead_days` for families with `proactive_prep_enabled`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { aiGatewayFetch, AI_CHAT_URL } from "@/server/aiGateway.server";
import { createFileRoute } from "@tanstack/react-router";

import { assertCronCaller } from "@/server/cronAuth.server";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { composeSystemPrompt } from "@/server/aiCore.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { isAiPaused, withAiBudget } from "@/server/aiBudget.server";
import {
  DEMO_MASTER_FAMILY_ID,
  DEMO_SANDBOX_FAMILY_ID,
} from "@/lib/demo/sandboxPolicy";

const AI_GATEWAY_URL = AI_CHAT_URL;
const MODEL = "google/gemini-2.5-flash";

async function generateDraft(familyId: string, item: any): Promise<string | null> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return null;
  const taskPrompt = `# TASK: PROACTIVE DRAFT
You are preparing a short, ready-to-send draft for an upcoming parental to-do.
The parent will review and refine it. Keep it concise (under 250 words),
friendly, and ready to copy-paste (e.g. an email body, a form answer, or a
note to a clinician).

## ITEM
- Title: ${item.title}
- Kind: ${item.kind}
- Due: ${item.due_date ?? "n/a"}${item.due_time ? ` ${item.due_time}` : ""}
- Notes: ${item.notes ?? "(none)"}

Write only the draft text. No preamble, no meta-commentary.`;
  const { prompt } = await composeSystemPrompt(familyId, taskPrompt);
  const res = await aiGatewayFetch(AI_GATEWAY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: prompt },
        { role: "user", content: "Generate the draft now." },
      ],
    }),
  }, { familyId, trigger: "cron" });
  if (!res.ok) return null;
  const json = (await res.json()) as any;
  return json?.choices?.[0]?.message?.content?.toString().trim() ?? null;
}

export const Route = createFileRoute("/api/public/cron/proactive-prep")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await assertCronCaller(request);
        if (denied) return denied;
        const wrapped = await withGoalRun("proactive_planning_prep", async () => {
          const client = supabaseAdmin as any;
          const { data: settings } = await client
            .from("family_settings")
            .select("family_id, proactive_prep_enabled, proactive_prep_lead_days")
            .eq("proactive_prep_enabled", true)
            .eq("is_deleted", false)
            // The demo tenants are curated + rebuilt by the demo reset only.
            // Auto-planning here created empty days that hid the curated day.
            .not(
              "family_id",
              "in",
              `(${DEMO_MASTER_FAMILY_ID},${DEMO_SANDBOX_FAMILY_ID})`,
            );

          let drafted = 0;
          for (const s of (settings ?? []) as any[]) {
            const lead = Math.max(1, Math.min(30, Number(s.proactive_prep_lead_days ?? 3)));
            const today = new Date();
            const limit = new Date(today.getTime() + lead * 86_400_000);
            const fromIso = today.toISOString().slice(0, 10);
            const toIso = limit.toISOString().slice(0, 10);
            const { data: items } = await client
              .from("future_timeline_items")
              .select("id, title, notes, kind, due_date, due_time, metadata")
              .eq("family_id", s.family_id)
              .eq("is_deleted", false)
              .in("status", ["pending", "in_progress"])
              .is("ai_draft", null)
              .not("due_date", "is", null)
              .gte("due_date", fromIso)
              .lte("due_date", toIso)
              .limit(10);
            if (await isAiPaused(s.family_id)) continue;
            for (const item of (items ?? []) as any[]) {
              // Zero-LLM first — only call the model when the item explicitly
              // needs free-form copy (appointments, or items flagged via
              // metadata.requires_freeform_copy). Reminders/milestones get a
              // deterministic checklist draft for $0.
              const meta = (item as any).metadata ?? {};
              const needsLlm =
                item.kind === "appointment" || Boolean(meta?.requires_freeform_copy);
              let draft: string | null = null;
              let modelUsed = "deterministic";
              if (!needsLlm) {
                const when = `${item.due_date}${item.due_time ? ` ${item.due_time}` : ""}`;
                draft = [
                  `Prep notes for: ${item.title}`,
                  `When: ${when}`,
                  item.notes ? `Context: ${item.notes}` : null,
                  "",
                  "Checklist:",
                  "- Confirm time & location",
                  "- Gather any documents or items needed",
                  "- Block 15 min the day before for a quick review",
                ]
                  .filter(Boolean)
                  .join("\n");
              } else {
                const budgeted = await withAiBudget(s.family_id, "proactive_planning_prep", 1, async () =>
                  generateDraft(s.family_id, item),
                );
                if (!budgeted.ok) break; // budget gone or module disabled
                draft = budgeted.result;
                modelUsed = MODEL;
              }
              if (!draft) continue;
              await client
                .from("future_timeline_items")
                .update({
                  ai_draft: draft.slice(0, 8000),
                  ai_draft_generated_at: new Date().toISOString(),
                  ai_draft_model: modelUsed,
                })
                .eq("id", item.id)
                .eq("family_id", s.family_id);
              drafted++;
            }
            if ((items ?? []).length) {
              await client
                .from("family_settings")
                .update({ bear_unread_at: new Date().toISOString() })
                .eq("family_id", s.family_id);
            }
          }
          return { drafted };
        });
        if (!wrapped.ok) {
          return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        }
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
