/**
 * Phase 7.2 — Social Graph Memory (v4: Store B only).
 *
 * Nightly at 23:30. For each family with the goal enabled:
 *   1. Pull yesterday's `planned_day_items` (joined to `planned_days` by
 *      plan_date, with concept labels), family_events, and logbook notes.
 *   2. Pull the existing social_contacts roster as known names + aliases.
 *   3. Ask Gemini 2.5 Pro (tool-call) to emit interaction triples
 *      { contact_name, outcome, evidence }.
 *   4. Upsert any new contacts, then idempotently insert
 *      social_interactions rows for yesterday.
 *
 * Read-only against the planner; never mutates `planned_day_items`.
 * Wrapped in withGoalRun("social_graph_memory"). Honors agent_goals.enabled.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { withGoalRun } from "@/server/agentWatchdog.server";
import { isAiPaused, withAiBudget } from "@/server/aiBudget.server";

const AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";

type Triple = {
  contact_name: string;
  outcome: "positive" | "neutral" | "dysregulating";
  evidence: string;
};

async function processFamily(familyId: string, dayDate: string): Promise<{
  contacts_added: number;
  interactions_added: number;
  reason?: string;
}> {
  const client = supabaseAdmin as any;
  const sinceTs = `${dayDate}T00:00:00.000Z`;
  const untilTs = `${dayDate}T23:59:59.999Z`;

  const [{ data: planner }, { data: events }, { data: logbook }, { data: contacts }] =
    await Promise.all([
      // v4 Slice C — Store-B read. Yesterday's planned_day_items joined via
      // planned_days(plan_date) so we no longer touch the decommissioned
      // planner_items table.
      client
        .from("planned_day_items")
        .select(
          "id, start_time, metadata, activity_concept_id, activity_concepts(label), planned_days!inner(plan_date)",
        )
        .eq("family_id", familyId)
        .eq("planned_days.plan_date", dayDate)
        .eq("is_deleted", false)
        .limit(80),
      client
        .from("family_events")
        .select("kind, summary, occurred_at, metadata")
        .eq("family_id", familyId)
        .gte("occurred_at", sinceTs)
        .lte("occurred_at", untilTs)
        .limit(80),
      client
        .from("daily_logbook_entries")
        .select("notes")
        .eq("family_id", familyId)
        .eq("entry_date", dayDate)
        .eq("is_deleted", false)
        .limit(20),
      client
        .from("social_contacts")
        .select("id, display_name, aliases, relationship")
        .eq("family_id", familyId)
        .eq("is_deleted", false)
        .limit(200),
    ]);


  const inputs = {
    date: dayDate,
    planner: (planner ?? []).map((p: any) => ({
      time: p.start_time,
      label: p.activity_concepts?.label,
      meta: p.metadata,
    })),
    events: events ?? [],
    logbook: logbook ?? [],
    known_contacts: (contacts ?? []).map((c: any) => ({
      name: c.display_name,
      aliases: c.aliases,
      relationship: c.relationship,
    })),
  };

  if (inputs.planner.length + inputs.events.length + inputs.logbook.length === 0) {
    return { contacts_added: 0, interactions_added: 0, reason: "no-signals" };
  }

  // Zero-LLM pre-pass — bail out if the day's text has no proper-noun-shaped
  // tokens AND none of the known contact aliases appear. Saves the LLM call
  // entirely on quiet days (the common case for kids without therapy/school).
  const haystack = JSON.stringify({
    planner: inputs.planner,
    events: inputs.events,
    logbook: inputs.logbook,
  });
  const properNounRegex = /\b[A-ZÄÖÜ][a-zäöüß]{2,}\b/;
  const knownAliases = (contacts ?? []).flatMap((c: any) => [c.display_name, ...(c.aliases ?? [])]).filter(Boolean);
  const aliasHit = knownAliases.some((a: string) => haystack.toLowerCase().includes(a.toLowerCase()));
  if (!aliasHit && !properNounRegex.test(haystack)) {
    return { contacts_added: 0, interactions_added: 0, reason: "no-name-signal" };
  }

  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return { contacts_added: 0, interactions_added: 0, reason: "missing-LOVABLE_API_KEY" };

  const systemPrompt =
    "You are Elija's family social-memory keeper. Read yesterday's day for ONE autistic child. " +
    "Extract every PERSON Elija interacted with (teachers, friends, family, therapists, neighbors). " +
    "Use the known_contacts roster when names match (incl. aliases); otherwise use the most natural name. " +
    "For each interaction, classify outcome as positive | neutral | dysregulating, and quote a short evidence snippet (≤120 chars). " +
    "If no people are mentioned, return an empty list. Reply ONLY via the structured tool call.";
  const userPrompt = `DATA (JSON):\n${JSON.stringify(inputs).slice(0, 14000)}`;

  const res = await fetch(AI_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "submit_interactions",
            description: "Submit the day's social interactions",
            parameters: {
              type: "object",
              properties: {
                interactions: {
                  type: "array",
                  maxItems: 20,
                  items: {
                    type: "object",
                    properties: {
                      contact_name: { type: "string" },
                      outcome: { type: "string", enum: ["positive", "neutral", "dysregulating"] },
                      evidence: { type: "string" },
                    },
                    required: ["contact_name", "outcome", "evidence"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["interactions"],
              additionalProperties: false,
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "submit_interactions" } },
    }),
  });

  if (!res.ok) return { contacts_added: 0, interactions_added: 0, reason: `ai-${res.status}` };
  const json = (await res.json()) as any;
  const callArgs = json?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!callArgs) return { contacts_added: 0, interactions_added: 0, reason: "no-tool-call" };

  let triples: Triple[] = [];
  try {
    triples = (JSON.parse(callArgs).interactions ?? []) as Triple[];
  } catch {
    return { contacts_added: 0, interactions_added: 0, reason: "bad-json" };
  }
  if (triples.length === 0) return { contacts_added: 0, interactions_added: 0, reason: "empty" };

  // Resolve / create contacts
  const contactIdByName = new Map<string, string>();
  for (const c of (contacts ?? []) as any[]) {
    contactIdByName.set(c.display_name.toLowerCase(), c.id);
    for (const a of (c.aliases ?? []) as string[]) contactIdByName.set(a.toLowerCase(), c.id);
  }

  let contactsAdded = 0;
  let interactionsAdded = 0;
  for (const t of triples) {
    const name = (t.contact_name ?? "").trim();
    if (!name) continue;
    let id = contactIdByName.get(name.toLowerCase());
    if (!id) {
      const { data: ins } = await client
        .from("social_contacts")
        .upsert(
          { family_id: familyId, display_name: name },
          { onConflict: "family_id,display_name" },
        )
        .select("id")
        .single();
      id = ins?.id as string | undefined;
      if (id) {
        contactIdByName.set(name.toLowerCase(), id);
        contactsAdded++;
      }
    }
    if (!id) continue;
    const { error } = await client.from("social_interactions").insert({
      family_id: familyId,
      contact_id: id,
      occurred_on: dayDate,
      outcome: t.outcome ?? "neutral",
      evidence: (t.evidence ?? "").slice(0, 200),
      model: MODEL,
    });
    if (!error) interactionsAdded++;
  }

  return { contacts_added: contactsAdded, interactions_added: interactionsAdded };
}

export const Route = createFileRoute("/api/public/cron/social-graph-memory")({
  server: {
    handlers: {
      POST: async () => {
        const wrapped = await withGoalRun("social_graph_memory", async () => {
          const client = supabaseAdmin as any;
          const yesterday = new Date(Date.now() - 24 * 3600_000).toISOString().slice(0, 10);
          const { data: enabledGoals } = await client
            .from("agent_goals")
            .select("family_id")
            .eq("slug", "social_graph_memory")
            .eq("enabled", true)
            .eq("is_deleted", false);
          const ids = new Set(((enabledGoals ?? []) as Array<{ family_id: string }>).map((g) => g.family_id));
          if (ids.size === 0) return { scanned: 0, contacts_added: 0, interactions_added: 0, skipped: "all-disabled" };
          let scanned = 0;
          let contacts_added = 0;
          let interactions_added = 0;
          let skipped = 0;
          for (const familyId of ids) {
            if (await isAiPaused(familyId)) { skipped++; continue; }
            const budgeted = await withAiBudget(familyId, "social_graph_memory", 2, async () =>
              processFamily(familyId, yesterday),
            );
            if (!budgeted.ok) { skipped++; continue; }
            scanned++;
            contacts_added += budgeted.result.contacts_added;
            interactions_added += budgeted.result.interactions_added;
          }
          return { scanned, contacts_added, interactions_added, skipped, day: yesterday };
        });
        if (!wrapped.ok) return Response.json({ ok: false, error: wrapped.error?.slice(0, 500) }, { status: 500 });
        return Response.json({ ok: true, ...wrapped.result });
      },
    },
  },
});
