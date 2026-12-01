/**
 * Zero-latency client-side search for the Planner Toolbox.
 *
 * Pure functions only — no async, no caching. Callers wrap `searchToolbox`
 * in a `useMemo` keyed on the live concept/routine arrays plus the query, so a
 * renamed activity is reflected on the very next render.
 *
 * Scoring priority (highest wins):
 *   1. prefix match on the label or on any word start
 *   2. substring match
 *   3. fuzzy match (ordered subsequence with a small gap budget)
 */

export function normalizeLabel(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Returns a score (higher = better) or `null` when the label does not match. */
export function scoreEntry(label: string, query: string): number | null {
  const q = normalizeLabel(query);
  if (q.length === 0) return 0;
  const l = normalizeLabel(label);
  if (l.length === 0) return null;

  if (l.startsWith(q)) return 1000;

  // Word-start prefix match.
  const words = l.split(/[\s\-_/·,.()]+/).filter(Boolean);
  let offset = 0;
  for (const word of words) {
    const at = l.indexOf(word, offset);
    offset = at + word.length;
    if (word.startsWith(q)) return 1000 - Math.min(at, 200);
  }

  const idx = l.indexOf(q);
  if (idx >= 0) return 600 - Math.min(idx, 200);

  // Fuzzy: ordered subsequence with a bounded number of skipped characters.
  const budget = q.length <= 3 ? 2 : Math.max(3, Math.ceil(q.length * 0.75));
  let gaps = 0;
  let cursor = 0;
  for (const ch of q) {
    const found = l.indexOf(ch, cursor);
    if (found < 0) return null;
    gaps += found - cursor;
    if (gaps > budget) return null;
    cursor = found + 1;
  }
  return 300 - Math.min(gaps, 200);
}

type ConceptLike = {
  label: string;
  priority?: number;
  usageCount?: number;
};

type RoutineLike = {
  name: string;
};

/** Best score over the source label and its translated label (bilingual search). */
function bestScore(label: string, query: string, alt?: (label: string) => string | null | undefined): number | null {
  const a = scoreEntry(label, query);
  const t = alt?.(label);
  const b = t && t !== label ? scoreEntry(t, query) : null;
  if (a === null) return b;
  return b === null ? a : Math.max(a, b);
}

function rankConcepts<T extends ConceptLike>(items: T[], query: string, alt?: (label: string) => string | null | undefined): T[] {
  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const score = bestScore(item.label, query, alt);
    if (score === null) continue;
    scored.push({ item, score });
  }
  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    const pa = a.item.priority ?? 0;
    const pb = b.item.priority ?? 0;
    if (pa !== pb) return pb - pa;
    const ua = a.item.usageCount ?? 0;
    const ub = b.item.usageCount ?? 0;
    if (ua !== ub) return ub - ua;
    return a.item.label.localeCompare(b.item.label);
  });
  return scored.map((s) => s.item);
}

function rankRoutines<T extends RoutineLike>(items: T[], query: string, alt?: (label: string) => string | null | undefined): T[] {
  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const score = bestScore(item.name, query, alt);
    if (score === null) continue;
    scored.push({ item, score });
  }
  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return a.item.name.localeCompare(b.item.name);
  });
  return scored.map((s) => s.item);
}

/**
 * Filters activities and routines against the same query. An empty/blank query
 * returns both lists untouched (in their incoming order).
 */
export function searchToolbox<C extends ConceptLike, R extends RoutineLike>(input: {
  concepts: C[];
  routines: R[];
  query: string;
  /** Optional translated wording of a label, so both languages match. */
  altLabel?: (label: string) => string | null | undefined;
}): { concepts: C[]; routines: R[] } {
  const q = normalizeLabel(input.query);
  if (q.length === 0) return { concepts: input.concepts, routines: input.routines };
  return {
    concepts: rankConcepts(input.concepts, q, input.altLabel),
    routines: rankRoutines(input.routines, q, input.altLabel),
  };
}
