/**
 * Phase 6.0 — AI Orchestrator (server-only).
 *
 * Single-entry abstraction for all LLM tasks that produce reviewable
 * proposals. Currently exposes one task: `extract_concept_metadata`, used by
 * the admin Symbols page to translate a parent's free-text "behavior memo"
 * into the strict Monotropism state.
 *
 * Every call (accepted, rejected, or just previewed) is persisted to
 * `ai_proposals` for audit + future training signal.
 */

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { composeSystemPrompt } from "./aiCore.server";
import { recordFamilyEvent } from "./familyEvents.server";
import { getVerifiedAdminFamily } from "./plannerSync.server";

const AI_ORCHESTRATOR_MODEL = "google/gemini-3-flash-preview";
const AI_GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

type ZoneKey =
  | "ground_floor"
  | "upstairs"
  | "basement"
  | "outside"
  | "vehicle"
  | "external"
  | "other";

const ZONE_LABELS: Record<ZoneKey, string> = {
  ground_floor: "Ground Floor",
  upstairs: "Upstairs",
  basement: "Basement",
  outside: "Outside",
  vehicle: "Vehicle",
  external: "External",
  other: "Other",
};

type LocationRow = {
  id: string;
  label: string;
  zone: ZoneKey;
  short_code: number;
};

export type ExtractedConceptMetadata = {
  locationId: string | null;
  cognitiveLoadInt: 1 | 2 | 3 | null;
  energyImpact: "charge" | "drain" | "neutral" | null;
  hyperfocusRisk: boolean;
  requiresTransitionSupport: boolean;
  rationale: string;
};

export type ExtractConceptMetadataInput = {
  accessToken: string;
  conceptId: string | null;
  conceptLabel: string;
  behaviorNotes: string;
  /** Current values so we can show a true diff in the UI. */
  current: {
    locationId: string | null;
    cognitiveLoadInt: 1 | 2 | 3 | null;
    energyImpact: "charge" | "drain" | "neutral" | null;
    hyperfocusRisk: boolean;
    requiresTransitionSupport: boolean;
  };
};

export type ExtractConceptMetadataResult = {
  proposalId: string;
  model: string;
  proposed: ExtractedConceptMetadata;
  /**
   * Echo back the locations so the UI can resolve `locationId` to a label
   * without re-fetching.
   */
  locations: Array<{ id: string; label: string; zone: ZoneKey; shortCode: number }>;
};

function buildExtractorPrompt(
  conceptLabel: string,
  notes: string,
  locations: LocationRow[],
) {
  const houseGraph = {
    z: Object.fromEntries(
      [...new Set(locations.map((l) => l.zone))].map((z) => [z, ZONE_LABELS[z]]),
    ),
    l: locations.map((l) => ({ id: l.id, n: l.label, z: l.zone, code: l.short_code })),
  };

  return `You are an expert autism scheduling assistant for ElijaOS.

TASK: Read the parent's free-text MEMO about a single activity and translate
it into the strict Monotropism state used by our routing engine.

FIELD MEANINGS (mathematical — used by the spatial + energy ledger):

- locationId: the UUID of the location where this activity happens. Pick from
  HOUSE_GRAPH.l[*].id. Use empty string "" if the memo gives no clear hint.

- cognitiveLoadInt: integer 1-3, or 0 if unknown.
  * 1 = easy / passive / familiar (e.g. listening to music in a calm space)
  * 2 = medium / engaging but well-rehearsed (e.g. brushing teeth, eating)
  * 3 = hard / new, unpredictable, or high sensory demand (e.g. therapy,
    crowded shop, doctor visit)
  * 0 = the memo gives no hint about difficulty

- energyImpact: enum "charge" | "drain" | "neutral" | "unknown".
  * "charge" REGULATES the child — restores capacity (special interests,
    safe-space rituals, motor stimming, riding the car). Use for activities
    that reliably calm or motivate.
  * "drain" COSTS brain power — depletes capacity (transitions, social
    demands, novel environments, masking).
  * "neutral" — no measurable effect either way.
  * "unknown" — the memo gives no hint.

- hyperfocusRisk: true if the activity is "sticky" — the child resists
  switching out of it (deep play, tablet, special interest). The router will
  only follow this with another sticky activity in the same location OR a
  biological anchor (mealtime / bathroom).

- requiresTransitionSupport: true if the child cannot enter or leave this
  activity alone — needs a bridging concept (transport, preparation ritual,
  visual countdown). Common for therapy, school, medical, supermarket.

- rationale: ONE short sentence (<= 200 chars) explaining which words in the
  memo drove the choices. This is shown to the parent for review.

INFER CONSERVATIVELY: when the memo is silent on a field, use the "unknown"
sentinel ("" / 0 / "unknown") and false for booleans rather than guessing.
The parent will review and accept per field.

CONCEPT_LABEL: ${JSON.stringify(conceptLabel)}

PARENT_MEMO:
${notes}

HOUSE_GRAPH:
${JSON.stringify(houseGraph)}`;
}

function parseExtractorResponse(raw: unknown): ExtractedConceptMetadata {
  const response = raw as {
    choices?: Array<{
      message?: { tool_calls?: Array<{ function?: { arguments?: string | unknown } }> };
    }>;
  };
  const args = response.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) throw new Error("ai-orchestrator-invalid-output");
  const parsed = (typeof args === "string" ? JSON.parse(args) : args) as Partial<{
    locationId: string | null;
    cognitiveLoadInt: number | null;
    energyImpact: string | null;
    hyperfocusRisk: boolean;
    requiresTransitionSupport: boolean;
    rationale: string;
  }>;

  const cog = parsed.cognitiveLoadInt;
  const cognitiveLoadInt: 1 | 2 | 3 | null =
    cog === 1 || cog === 2 || cog === 3 ? cog : null;

  const nrg = parsed.energyImpact;
  const energyImpact: "charge" | "drain" | "neutral" | null =
    nrg === "charge" || nrg === "drain" || nrg === "neutral" ? nrg : null;

  return {
    locationId: typeof parsed.locationId === "string" && parsed.locationId.length > 0
      ? parsed.locationId
      : null,
    cognitiveLoadInt,
    energyImpact,
    hyperfocusRisk: !!parsed.hyperfocusRisk,
    requiresTransitionSupport: !!parsed.requiresTransitionSupport,
    rationale: typeof parsed.rationale === "string" ? parsed.rationale.slice(0, 400) : "",
  };
}

export async function extractConceptMetadata(
  input: ExtractConceptMetadataInput,
): Promise<ExtractConceptMetadataResult> {
  const trimmed = input.behaviorNotes.trim();
  if (trimmed.length < 4) throw new Error("ai-extract-memo-too-short");
  if (trimmed.length > 4000) throw new Error("ai-extract-memo-too-long");

  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("ai-orchestrator-not-configured");

  const admin = await getVerifiedAdminFamily(input.accessToken);

  const { data: locationRows } = await supabaseAdmin
    .from("locations")
    .select("id, label, zone, short_code")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("sort_order", { ascending: true });

  const locations = (locationRows ?? []) as LocationRow[];
  const validLocationIds = new Set(locations.map((l) => l.id));

  const taskPrompt = buildExtractorPrompt(input.conceptLabel || "(unnamed)", trimmed, locations);
  const { prompt: systemPrompt, coreId } = await composeSystemPrompt(admin.familyId, taskPrompt);

  const aiResponse = await fetch(AI_GATEWAY_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: AI_ORCHESTRATOR_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content:
            "Extract the Monotropism metadata for this concept based strictly on the memo above.",
        },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "extract_concept_metadata",
            description:
              "Return the Monotropism metadata derived from the parent memo. Use null/false for any field the memo does not support.",
            parameters: {
              type: "object",
              properties: {
                locationId: {
                  type: "string",
                  description:
                    'UUID from HOUSE_GRAPH.l[*].id. Use empty string "" if the memo gives no clear hint.',
                },
                cognitiveLoadInt: {
                  type: "integer",
                  description:
                    "1 (easy) | 2 (medium) | 3 (hard). Use 0 if the memo gives no clear hint.",
                },
                energyImpact: {
                  type: "string",
                  enum: ["charge", "drain", "neutral", "unknown"],
                  description:
                    'Use "unknown" if the memo gives no clear hint.',
                },
                hyperfocusRisk: { type: "boolean" },
                requiresTransitionSupport: { type: "boolean" },
                rationale: { type: "string" },
              },
              required: [
                "locationId",
                "cognitiveLoadInt",
                "energyImpact",
                "hyperfocusRisk",
                "requiresTransitionSupport",
                "rationale",
              ],
            },
          },
        },
      ],
      tool_choice: {
        type: "function",
        function: { name: "extract_concept_metadata" },
      },
    }),
  });

  if (aiResponse.status === 429) throw new Error("ai-orchestrator-rate-limited");
  if (aiResponse.status === 402) throw new Error("ai-orchestrator-credits-required");
  if (!aiResponse.ok) {
    const bodyText = await aiResponse.text().catch(() => "<no-body>");
    console.error("[ai-orchestrator] gateway error", {
      status: aiResponse.status,
      statusText: aiResponse.statusText,
      body: bodyText.slice(0, 500),
      model: AI_ORCHESTRATOR_MODEL,
    });
    throw new Error(`ai-orchestrator-failed:${aiResponse.status}`);
  }

  let proposed: ExtractedConceptMetadata;
  try {
    proposed = parseExtractorResponse(await aiResponse.json());
  } catch (err) {
    console.error("[ai-orchestrator] parse failed", err);
    throw err;
  }

  // Reject hallucinated location IDs (model returning a UUID we don't own).
  if (proposed.locationId && !validLocationIds.has(proposed.locationId)) {
    proposed.locationId = null;
  }

  const { data: proposalRow, error: insertErr } = await (supabaseAdmin as any)
    .from("ai_proposals")
    .insert({
      family_id: admin.familyId,
      source: "admin_extract",
      task: "extract_concept_metadata",
      target_type: "activity_concept",
      target_id: input.conceptId,
      input_payload: {
        conceptLabel: input.conceptLabel,
        behaviorNotes: trimmed,
        current: input.current,
      },
      proposed_patch: proposed,
      rationale: proposed.rationale,
      model: AI_ORCHESTRATOR_MODEL,
      status: "pending",
      created_by: admin.userId,
      core_identity_id: coreId,
    })
    .select("id")
    .single();

  if (insertErr || !proposalRow) throw new Error("ai-orchestrator-proposal-write-failed");

  return {
    proposalId: proposalRow.id,
    model: AI_ORCHESTRATOR_MODEL,
    proposed,
    locations: locations.map((l) => ({
      id: l.id,
      label: l.label,
      zone: l.zone,
      shortCode: l.short_code,
    })),
  };
}

export type ResolveProposalInput = {
  accessToken: string;
  proposalId: string;
  status: "accepted" | "partially_accepted" | "rejected";
  acceptedFields: string[];
};

export async function resolveAiProposal(input: ResolveProposalInput) {
  const admin = await getVerifiedAdminFamily(input.accessToken);

  const { data: proposalRow } = await supabaseAdmin
    .from("ai_proposals")
    .select("id, task, target_type, target_id, input_payload")
    .eq("id", input.proposalId)
    .eq("family_id", admin.familyId)
    .maybeSingle();

  const { error } = await supabaseAdmin
    .from("ai_proposals")
    .update({
      status: input.status,
      accepted_fields: input.acceptedFields,
      reviewed_by: admin.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", input.proposalId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error("ai-proposal-resolve-failed");

  const conceptLabel =
    (proposalRow?.input_payload as Record<string, unknown> | null)?.conceptLabel ?? null;
  const verbMap: Record<string, string> = {
    accepted: "accepted",
    partially_accepted: "partially accepted",
    rejected: "rejected",
  };
  const verb = verbMap[input.status] ?? input.status;
  const summary = conceptLabel
    ? `AI metadata proposal ${verb} for "${conceptLabel}"`
    : `AI metadata proposal ${verb}`;

  await recordFamilyEvent({
    familyId: admin.familyId,
    eventType: "ai_proposal_resolved",
    source: "admin",
    severity: input.status === "rejected" ? "info" : "notable",
    relatedId: input.proposalId,
    createdBy: admin.userId,
    payload: {
      summary,
      status: input.status,
      acceptedFields: input.acceptedFields,
      task: proposalRow?.task ?? null,
      targetType: proposalRow?.target_type ?? null,
      targetId: proposalRow?.target_id ?? null,
      conceptLabel,
    },
  });

  return { ok: true };
}

// =============================================================
// Phase 6.3 — SMS reply task (used by /api/public/sms-inbound)
// =============================================================

export type ReplyToSmsInput = {
  familyId: string;
  fromE164: string;
  body: string;
  parentDisplayName?: string | null;
};

export type ReplyToSmsResult = {
  reply: string;
  proposalId: string | null;
  coreId: string | null;
};

const SMS_TASK_PROMPT = `# TASK: REPLY TO INBOUND SMS

You are receiving a text message from one of Elija's parents/caregivers on
their personal phone. They might be:
- logging the day's mood / sleep ("slept badly", "great morning, mood 4/5")
- logging a notable moment ("meltdown at the supermarket", "ate a full lunch")
- asking a quick question ("what's on his afternoon?")
- venting or thinking aloud
- sending a one-word check-in

# AVAILABLE TOOLS — USE THEM WHEN APPROPRIATE

You can act, not only chat. When the parent gives you a piece of information
worth keeping, call ONE tool:

- log_daily_entry — for the day's overall sleep/mood/notes for today.
  Use when the parent mentions sleep quality, mood, or a daily summary.
  Ratings are 1–5 (1 worst, 5 best). Omit a rating if unclear.
- record_family_event — for a single notable moment that is NOT a daily
  rating (e.g. "meltdown at the supermarket", "first time tied his shoes").

After a tool call, the system will run it and you will produce a SHORT
TwiML-friendly confirmation in your bear-brother voice (e.g. "Noted — sleep
2/5, mood 3. I am watching over him.").

If the message is just a question or chitchat, do NOT call a tool — just reply.

# CONSTRAINTS
- Reply in ONE SMS. Hard limit: 320 characters. Aim for under 160.
- No markdown, no bullet points, no emoji unless the parent used one first.
- Mirror the parent's language (DE/EN). If unclear, use English.
- Always sound like the bear-brother: warm, short, present, never clinical.
`;

const SMS_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "log_daily_entry",
      description:
        "Upsert today's daily logbook entry for Elija (sleep + mood + notes). Use when the parent reports the day's overall state.",
      parameters: {
        type: "object",
        properties: {
          sleepRating: {
            type: "integer",
            description: "1 (worst) to 5 (best). Use 0 if unknown.",
          },
          moodRating: {
            type: "integer",
            description: "1 (worst) to 5 (best). Use 0 if unknown.",
          },
          notes: {
            type: "string",
            description: "Free-text notes for the day. Use empty string if none.",
          },
        },
        required: ["sleepRating", "moodRating", "notes"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "record_family_event",
      description:
        "Append a single notable moment to the family timeline (NOT a daily rating). Use for meltdowns, wins, observations.",
      parameters: {
        type: "object",
        properties: {
          summary: {
            type: "string",
            description: "One-sentence summary of what happened. Max 200 chars.",
          },
        },
        required: ["summary"],
      },
    },
  },
];

function truncateSmsBody(text: string, max = 320): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= max) return cleaned;
  return cleaned.slice(0, max - 1).trimEnd() + "…";
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

type SmsToolCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
};

type SmsToolResult = {
  toolName: string;
  ok: boolean;
  message: string;
  payload: Record<string, unknown>;
};

async function executeSmsTool(
  call: SmsToolCall,
  ctx: { familyId: string; userId: string | null; fromE164: string },
): Promise<SmsToolResult> {
  const client = supabaseAdmin as any;

  if (call.name === "log_daily_entry") {
    const sleepRaw = Number(call.args.sleepRating ?? 0);
    const moodRaw = Number(call.args.moodRating ?? 0);
    const sleepRating =
      sleepRaw >= 1 && sleepRaw <= 5 ? Math.round(sleepRaw) : null;
    const moodRating =
      moodRaw >= 1 && moodRaw <= 5 ? Math.round(moodRaw) : null;
    const notes =
      typeof call.args.notes === "string" ? call.args.notes.trim() : "";
    const entryDate = todayIsoDate();

    const { data: existing } = await client
      .from("daily_logbook_entries")
      .select("id")
      .eq("family_id", ctx.familyId)
      .eq("entry_date", entryDate)
      .eq("is_deleted", false)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const payload: Record<string, unknown> = {
      family_id: ctx.familyId,
      entry_date: entryDate,
      updated_by: ctx.userId,
    };
    if (sleepRating !== null) payload.sleep_rating = sleepRating;
    if (moodRating !== null) payload.mood_rating = moodRating;
    if (notes) payload.notes = notes;

    let entryId: string | null = existing?.id ?? null;
    let isNew = false;
    if (existing?.id) {
      await client
        .from("daily_logbook_entries")
        .update(payload)
        .eq("id", existing.id)
        .eq("family_id", ctx.familyId);
    } else {
      isNew = true;
      const { data: created, error } = await client
        .from("daily_logbook_entries")
        .insert({ ...payload, created_by: ctx.userId })
        .select("id")
        .single();
      if (error) {
        return {
          toolName: call.name,
          ok: false,
          message: "Could not save daily logbook entry.",
          payload: { sleepRating, moodRating, notes, entryDate },
        };
      }
      entryId = created?.id ?? null;
    }

    const summary = `SMS log (${entryDate})${
      sleepRating !== null ? ` · sleep ${sleepRating}/5` : ""
    }${moodRating !== null ? ` · mood ${moodRating}/5` : ""}${
      notes ? ` · "${notes.slice(0, 80)}"` : ""
    }`;

    await recordFamilyEvent({
      familyId: ctx.familyId,
      eventType: isNew ? "logbook_entry_created" : "logbook_entry_updated",
      source: "sms",
      severity: "info",
      relatedId: entryId,
      createdBy: ctx.userId,
      payload: {
        summary,
        entryDate,
        sleepRating,
        moodRating,
        notes,
        viaSms: true,
        fromE164: ctx.fromE164,
      },
    });

    return {
      toolName: call.name,
      ok: true,
      message: summary,
      payload: { sleepRating, moodRating, notes, entryDate, entryId },
    };
  }

  if (call.name === "record_family_event") {
    const summary =
      typeof call.args.summary === "string"
        ? call.args.summary.trim().slice(0, 200)
        : "";
    if (!summary) {
      return {
        toolName: call.name,
        ok: false,
        message: "Missing summary for family event.",
        payload: {},
      };
    }
    await recordFamilyEvent({
      familyId: ctx.familyId,
      eventType: "sms_observation",
      source: "sms",
      severity: "notable",
      relatedId: null,
      createdBy: ctx.userId,
      payload: { summary, viaSms: true, fromE164: ctx.fromE164 },
    });
    return {
      toolName: call.name,
      ok: true,
      message: `Logged: "${summary}"`,
      payload: { summary },
    };
  }

  return {
    toolName: call.name,
    ok: false,
    message: `Unknown tool ${call.name}`,
    payload: {},
  };
}

export async function replyToSms(input: ReplyToSmsInput): Promise<ReplyToSmsResult> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) {
    return {
      reply: "ElijaOS AI is offline right now. Please try again shortly.",
      proposalId: null,
      coreId: null,
    };
  }

  const { prompt: systemPrompt, coreId } = await composeSystemPrompt(
    input.familyId,
    SMS_TASK_PROMPT,
  );
  const userLine = input.parentDisplayName
    ? `[${input.parentDisplayName} via SMS]\n${input.body}`
    : `[SMS from ${input.fromE164}]\n${input.body}`;

  // Look up the parent user_id (if any) so tool actions are attributed.
  let parentUserId: string | null = null;
  try {
    const { data: link } = await (supabaseAdmin as any)
      .from("parent_phone_links")
      .select("user_id")
      .eq("family_id", input.familyId)
      .eq("phone_e164", input.fromE164)
      .eq("is_deleted", false)
      .maybeSingle();
    parentUserId = link?.user_id ?? null;
  } catch {
    parentUserId = null;
  }

  const messages: Array<Record<string, unknown>> = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userLine },
  ];

  let replyText = "Got it — noted. (ElijaOS AI)";
  const toolResults: SmsToolResult[] = [];

  async function callGateway(includeTools: boolean) {
    return fetch(AI_GATEWAY_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: AI_ORCHESTRATOR_MODEL,
        messages,
        ...(includeTools ? { tools: SMS_TOOLS, tool_choice: "auto" } : {}),
      }),
    });
  }

  try {
    // Round 1 — let the model optionally call a tool.
    const first = await callGateway(true);
    if (!first.ok) {
      const status = first.status;
      console.error("[ai-orchestrator] sms reply gateway error r1", {
        status,
        statusText: first.statusText,
      });
      if (status === 429)
        replyText = "I'm a little overloaded — try again in a minute. 🐻";
      else if (status === 402)
        replyText = "ElijaOS AI is out of credits for now. Please check the app.";
    } else {
      const data = (await first.json()) as {
        choices?: Array<{
          message?: {
            content?: string;
            tool_calls?: Array<{
              id: string;
              function?: { name?: string; arguments?: string | unknown };
            }>;
          };
        }>;
      };
      const msg = data.choices?.[0]?.message;
      const toolCalls = msg?.tool_calls ?? [];

      if (toolCalls.length > 0) {
        // Execute every tool call, then ask the model to confirm.
        const assistantMessage: Record<string, unknown> = {
          role: "assistant",
          content: msg?.content ?? "",
          tool_calls: toolCalls,
        };
        messages.push(assistantMessage);

        for (const tc of toolCalls) {
          const name = tc.function?.name ?? "";
          let args: Record<string, unknown> = {};
          try {
            const raw = tc.function?.arguments;
            args =
              typeof raw === "string"
                ? (JSON.parse(raw) as Record<string, unknown>)
                : ((raw ?? {}) as Record<string, unknown>);
          } catch {
            args = {};
          }
          const result = await executeSmsTool(
            { id: tc.id, name, args },
            {
              familyId: input.familyId,
              userId: parentUserId,
              fromE164: input.fromE164,
            },
          );
          toolResults.push(result);
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            name,
            content: JSON.stringify({
              ok: result.ok,
              message: result.message,
              ...result.payload,
            }),
          });
        }

        // Round 2 — bear-brother confirmation, no further tools.
        const second = await callGateway(false);
        if (second.ok) {
          const data2 = (await second.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const raw2 = data2.choices?.[0]?.message?.content?.trim();
          if (raw2) replyText = truncateSmsBody(raw2);
          else if (toolResults.every((r) => r.ok))
            replyText = "Noted in his history. I am watching over him. 🐻";
        } else {
          replyText = toolResults.every((r) => r.ok)
            ? "Noted in his history. I am watching over him. 🐻"
            : "I tried to log that but something failed. Please try in the app.";
        }
      } else {
        const raw = msg?.content?.trim();
        if (raw) replyText = truncateSmsBody(raw);
      }
    }
  } catch (err) {
    console.error("[ai-orchestrator] sms reply fetch failed", err);
  }

  let proposalId: string | null = null;
  try {
    const { data } = await (supabaseAdmin as any)
      .from("ai_proposals")
      .insert({
        family_id: input.familyId,
        source: "sms_inbound",
        task: "sms_reply",
        target_type: "sms",
        target_id: null,
        input_payload: { fromE164: input.fromE164, body: input.body },
        proposed_patch: {
          reply: replyText,
          toolResults: toolResults.map((r) => ({
            tool: r.toolName,
            ok: r.ok,
            message: r.message,
          })),
        },
        rationale: null,
        model: AI_ORCHESTRATOR_MODEL,
        status: "accepted",
        core_identity_id: coreId,
      })
      .select("id")
      .single();
    proposalId = data?.id ?? null;
  } catch (err) {
    console.error("[ai-orchestrator] sms proposal write failed", err);
  }

  return { reply: replyText, proposalId, coreId };
}
