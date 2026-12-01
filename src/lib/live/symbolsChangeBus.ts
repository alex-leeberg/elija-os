/**
 * symbolsChangeBus — "the artwork just changed, re-read now" ping.
 *
 * The live channel already listens to `families`, `symbol_sets` and
 * `symbol_assets`, but the WAL round-trip can take a beat and a signed-URL
 * refresh must feel instant on the device that pressed the button. So every
 * writer also broadcasts on the very same channel name the provider listens
 * on (`live-state:<familyId>`); `supabase-js` sends this over HTTP when the
 * channel is not subscribed, so no extra socket is opened.
 */
import { supabase } from "@/integrations/supabase/client";

export const SYMBOLS_CHANGED_EVENT = "symbols:changed";

export async function publishSymbolsChanged(familyId: string | null | undefined) {
  if (!familyId) return;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(SYMBOLS_CHANGED_EVENT, { detail: { familyId } }));
  try {
    await supabase.channel(`live-state:${familyId}`).send({
      type: "broadcast",
      event: SYMBOLS_CHANGED_EVENT,
      payload: { at: Date.now() },
    });
  } catch {
    // Best-effort only — the postgres_changes listeners are the guarantee.
  }
}
