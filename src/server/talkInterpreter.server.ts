/**
 * talkInterpreter.server — counted patterns from the talker, for the parents.
 *
 * Reads only what the child already said (the stored talker messages), counts
 * it with the pure rules in `@elija-os/core/talk/talkInterpreter` and returns
 * the patterns WITH their evidence. No AI, no free text, no child-facing
 * effect — and a family can switch it off (`feature_flags.talker_interpreter`).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { KID_MESSAGE_SOURCE } from "@elija-os/core/kid/childMessages";
import {
  TALK_INTERPRETER_WINDOW_DAYS,
  buildTalkSuggestions,
  isInterpreterEnabled,
  type TalkSuggestion,
} from "@elija-os/core/talk/talkInterpreter";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

const db = () => supabaseAdmin as any;

export type TalkInterpreterState = {
  enabled: boolean;
  windowDays: number;
  suggestions: TalkSuggestion[];
};

export async function getTalkInterpreterState(
  accessToken: string,
): Promise<TalkInterpreterState> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();

  const { data: settings } = await client
    .from("family_settings")
    .select("feature_flags")
    .eq("family_id", admin.familyId)
    .maybeSingle();
  const enabled = isInterpreterEnabled(
    (settings?.feature_flags as Record<string, unknown> | null) ?? null,
  );
  if (!enabled) {
    return { enabled: false, windowDays: TALK_INTERPRETER_WINDOW_DAYS, suggestions: [] };
  }

  const since = new Date(
    Date.now() - TALK_INTERPRETER_WINDOW_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const { data: rows } = await client
    .from("agent_notifications")
    .select("created_at, metadata")
    .eq("family_id", admin.familyId)
    .gte("created_at", since)
    .contains("metadata", { source: KID_MESSAGE_SOURCE })
    .order("created_at", { ascending: false })
    .limit(500);

  const events = ((rows ?? []) as Array<{ created_at: string; metadata: any }>)
    .filter((row) => typeof row.metadata?.phrase_id === "string")
    .map((row) => ({
      phraseId: row.metadata.phrase_id as string,
      area: (row.metadata.area as string | undefined) ?? null,
      urgency: (row.metadata.talk_urgency as string | undefined) ?? null,
      at: row.created_at,
    }));

  return {
    enabled: true,
    windowDays: TALK_INTERPRETER_WINDOW_DAYS,
    suggestions: buildTalkSuggestions(events as never),
  };
}

/** The family switch — parents may turn the interpreter off at any time. */
export async function setTalkInterpreterEnabled(
  accessToken: string,
  input: { enabled: boolean },
): Promise<{ enabled: boolean }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = db();
  const { data: settings } = await client
    .from("family_settings")
    .select("id, feature_flags")
    .eq("family_id", admin.familyId)
    .maybeSingle();
  // PATCH semantics: keep every other flag exactly as it is.
  const flags = {
    ...((settings?.feature_flags as Record<string, unknown> | null) ?? {}),
    talker_interpreter: input.enabled,
  };
  if (settings?.id) {
    await client
      .from("family_settings")
      .update({ feature_flags: flags, updated_by: admin.userId })
      .eq("id", settings.id);
  } else {
    await client.from("family_settings").insert({
      family_id: admin.familyId,
      feature_flags: flags,
      created_by: admin.userId,
      updated_by: admin.userId,
    });
  }
  return { enabled: input.enabled };
}
