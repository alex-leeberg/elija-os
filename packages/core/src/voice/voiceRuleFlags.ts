/** Marks history rows where a speaker rule stepped in or was broken, so bugs are easy to find. */
export type FlagRow = { id: string; device_id: string; trigger: string | null; text: string | null; outcome: string; reason: string | null; occurred_at: string };
export type RuleFlag = { code: "R1" | "R2" | "R3" | "R4"; kind: "applied" | "violation" };

/** A "now" line without a "done" line on the same device in the 15 s before it. */
export const DONE_PAIR_WINDOW_MS = 15_000;

export function flagVoiceRows(rows: FlagRow[]): Map<string, RuleFlag> {
  const out = new Map<string, RuleFlag>();
  const sorted = [...rows].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
  sorted.forEach((r, i) => {
    const m = r.reason?.match(/^(R[1-4])\b/);
    if (m) { out.set(r.id, { code: m[1] as RuleFlag["code"], kind: "applied" }); return; }
    if (r.trigger !== "announce" || r.outcome !== "queued") return;
    const t = Date.parse(r.occurred_at);
    let sawEarlier = false;
    for (let j = i - 1; j >= 0; j--) {
      const p = sorted[j];
      if (p.device_id !== r.device_id) continue;
      const dt = t - Date.parse(p.occurred_at);
      if (dt > DONE_PAIR_WINDOW_MS) break;
      if (p.trigger === "done") return;
      if (p.trigger === "announce") sawEarlier = true;
    }
    // First "now" of a session after nothing finished is fine only if no plan line came just before.
    const prevDone = sorted.slice(0, i).reverse().find((p) => p.device_id === r.device_id && (p.trigger === "done" || p.trigger === "announce"));
    if (prevDone && !sawEarlier) out.set(r.id, { code: "R4", kind: "violation" });
  });
  return out;
}
