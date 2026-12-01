/**
 * Picture fallback order when the active theme has no artwork for an activity:
 * the family's own private themes first, then the official open-source "Klar"
 * symbol set. Community themes of other families never count.
 */
export const OFFICIAL_FALLBACK_RANK = ["klar"] as const;

export type FallbackCandidate = {
  id: string;
  name: string | null;
  family_id: string;
  visibility: "official" | "community" | "private";
};

const officialRank = (name: string | null): number => {
  const n = (name ?? "").trim().toLowerCase();
  const i = OFFICIAL_FALLBACK_RANK.findIndex((k) => n === k);
  return i === -1 ? OFFICIAL_FALLBACK_RANK.length : i;
};

export function orderFallbackSets<T extends FallbackCandidate>(
  sets: T[],
  opts: { familyId: string; activeSetId: string | null },
): T[] {
  const seen = new Set<string>();
  const usable = sets.filter((s) => {
    if (s.id === opts.activeSetId || seen.has(s.id)) return false;
    seen.add(s.id);
    if (s.visibility === "official") return true;
    return s.visibility === "private" && s.family_id === opts.familyId;
  });
  const priv = usable.filter((s) => s.visibility !== "official");
  const official = usable
    .filter((s) => s.visibility === "official")
    .map((s, i) => ({ s, i }))
    .sort((a, b) => officialRank(a.s.name) - officialRank(b.s.name) || a.i - b.i)
    .map((x) => x.s);
  return [...priv, ...official];
}
