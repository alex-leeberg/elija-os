/**
 * kidSettingsChangeBus — "Kid View settings just changed" ping.
 *
 * Same pattern as symbolsChangeBus: the writer broadcasts on the provider's
 * own channel (`live-state:<familyId>`), so the child's iPad applies the new
 * bear appearance in the same second instead of waiting for the WAL echo.
 * The `family_settings` postgres_changes listener stays the guarantee.
 */
import { supabase } from "@/integrations/supabase/client";
import { parseBearPresence, type BearPresenceMode } from "@elija-os/core/kid/bearPresence";

export const KID_SETTINGS_CHANGED_EVENT = "kid-settings:changed";

export type KidSettingsPing = { bearPresence?: BearPresenceMode };

/** Keeps only fields we know, so a foreign payload can never inject state. */
export function parseKidSettingsPing(raw: unknown): KidSettingsPing {
  const r = (raw ?? {}) as { bearPresence?: unknown };
  return typeof r.bearPresence === "string" ? { bearPresence: parseBearPresence(r.bearPresence) } : {};
}

export async function publishKidSettingsChanged(familyId: string | null | undefined, ping: KidSettingsPing = {}) {
  if (!familyId) return;
  try {
    await supabase.channel(`live-state:${familyId}`).send({
      type: "broadcast",
      event: KID_SETTINGS_CHANGED_EVENT,
      payload: { ...ping, at: Date.now() },
    });
  } catch {
    // Best-effort only.
  }
}
