/**
 * talkWording — the family's own formulation of a talker sentence.
 *
 * The board still owns the PLACES; only the wording of a place may differ per
 * family ("Ich habe Schmerzen." → "Mir tut was weh."). Resolution order is the
 * same as for pictures:
 *
 *   1. the family's active wording,
 *   2. the founder standard (`familyId === null`),
 *   3. the sentence baked into `talkUtterance.ts`.
 *
 * A clip is keyed by its TEXT, so an earlier wording keeps its recording and
 * switching back to it costs nothing.
 */

export const TALK_WORDING_MAX_LENGTH = 120;

export type TalkWordingRow = {
  familyId: string | null;
  phraseId: string;
  locale: string;
  text: string;
  isActive: boolean;
};

/**
 * One spoken sentence, or `null` when the input cannot be spoken: empty,
 * too long, or carrying a link / markup instead of a sentence.
 */
export function normalizeTalkWording(input: string | null | undefined): string | null {
  if (typeof input !== "string") return null;
  const cleaned = input.replace(/\s+/g, " ").trim();
  if (cleaned.length === 0) return null;
  if (cleaned.length > TALK_WORDING_MAX_LENGTH) return null;
  if (/https?:\/\//i.test(cleaned) || /www\./i.test(cleaned)) return null;
  if (/[<>{}]/.test(cleaned)) return null;
  return cleaned;
}

/** Active wordings for one locale: `phraseId → text`, family beats standard. */
export function activeTalkWordings(
  rows: readonly TalkWordingRow[],
  familyId: string | null,
  locale: string,
): Map<string, string> {
  const standard = new Map<string, string>();
  const family = new Map<string, string>();
  for (const row of rows) {
    if (!row.isActive) continue;
    if (row.locale !== locale) continue;
    const text = normalizeTalkWording(row.text);
    if (!text) continue;
    if (row.familyId === null) standard.set(row.phraseId, text);
    else if (familyId !== null && row.familyId === familyId) family.set(row.phraseId, text);
  }
  const out = new Map(standard);
  for (const [id, text] of family) out.set(id, text);
  return out;
}

/** The wording of ONE place, falling back to the sentence in the code. */
export function resolveTalkWording(
  rows: readonly TalkWordingRow[],
  input: { familyId: string | null; phraseId: string; locale: string; fallback: string },
): string {
  return (
    activeTalkWordings(rows, input.familyId, input.locale).get(input.phraseId) ?? input.fallback
  );
}

/** Earlier wordings of one place, newest first — the "go back" list. */
export function talkWordingHistory<T extends { text: string; isActive: boolean; createdAt: string }>(
  rows: readonly T[],
  limit = 10,
): T[] {
  return [...rows]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter((row, index, all) => all.findIndex((other) => other.text === row.text) === index)
    .slice(0, Math.max(1, limit));
}
